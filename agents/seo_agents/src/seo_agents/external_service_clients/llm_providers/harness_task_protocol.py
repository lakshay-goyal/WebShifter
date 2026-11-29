"""The harness task-file protocol: every model call becomes a content-addressed task file that the host agent
(Claude Code, Codex, OpenCode) answers; reruns replay the answers.

Layout under the output root (`SEO_OUTPUT_DIR`, default `./context/seo`):

    tasks/<id>.json              one pending task (written atomically)
    tasks/_prompts/<sha256>.md   a shared system prompt, stored once
    tasks/index.json             pending ids grouped by agent, in answering order
    tasks/_runs/<run_id>.json    the task ids a run referenced (used by `seo-agents tasks prune`)
    answers/<id>.json            {"id": ..., "answer": {...} | "text"}, written by the host agent

id = sha256(canonical_json([PROTOCOL_VERSION, agent, system_sha, input_messages, output_schema, variant]))[:32].
Tier, model name and temperature are hints only: the host agent is one model. See docs/harness-task-protocol.md.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import secrets
import tempfile
import threading

from seo_agents.utils.config import setting_text

PROTOCOL_VERSION = 1


def canonical_json(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(',', ':'), default=str)


def sha256_text(text):
    return hashlib.sha256((text or '').encode('utf-8')).hexdigest()


def task_id(agent, system, input_messages, output_schema=None, variant=0):
    """Content address of one model call. input_messages: [[role, text], ...] after the system prompt (repair turns
    included, so every repair attempt has its own id)."""
    payload = [PROTOCOL_VERSION, agent, sha256_text(system), [list(m) for m in input_messages or []],
               output_schema, variant]
    return hashlib.sha256(canonical_json(payload).encode('utf-8')).hexdigest()[:32]


def _json_or_text(text):
    try:
        return json.loads(text)
    except (TypeError, ValueError):
        return text


def utc_now():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def new_run_id():
    return datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S') + '-' + secrets.token_hex(2)


_RUN_ID = setting_text('SEO_RUN_ID', empty_means_default=True) or new_run_id()


def current_run_id():
    return _RUN_ID


@dataclass
class HarnessTask:
    id: str
    agent: str
    system: str
    turns: list
    output_schema: dict | None = None
    tier_hint: str = 'default'
    temperature_hint: float = 0
    prompt_path: str | None = None
    max_output_tokens: int | None = None
    variant: int = 0
    run_id: str = field(default_factory=current_run_id)
    created_at: str = field(default_factory=utc_now)

    @classmethod
    def build(cls, *, agent, system, turns, schema=None, tier_hint='default', temperature_hint=0, prompt_path=None,
              max_output_tokens=None, variant=0):
        turns = [[str(role), str(text)] for role, text in turns or []]
        return cls(id=task_id(agent, system, turns, schema, variant), agent=agent, system=system or '', turns=turns,
                   output_schema=schema, tier_hint=tier_hint, temperature_hint=temperature_hint, prompt_path=prompt_path,
                   max_output_tokens=max_output_tokens, variant=variant)

    @property
    def system_sha(self):
        return sha256_text(self.system)

    @property
    def history(self):
        """[{answer, feedback}] from the repair turns: (ai, human) pairs after the first human turn."""
        rest = self.turns[1:]
        pairs = []
        for index in range(0, len(rest) - 1, 2):
            if rest[index][0] == 'ai':
                pairs.append({'answer': rest[index][1], 'feedback': rest[index + 1][1]})
        return pairs

    @property
    def attempt(self):
        return 1 + len(self.history)

    def to_json(self):
        first = self.turns[0][1] if self.turns else ''
        return {'protocol': PROTOCOL_VERSION, 'id': self.id, 'agent': self.agent, 'tier_hint': self.tier_hint,
                'temperature_hint': self.temperature_hint, 'prompt_path': self.prompt_path,
                'system_ref': '_prompts/' + self.system_sha + '.md', 'input': {'packet': _json_or_text(first)},
                'output_schema': self.output_schema, 'attempt': self.attempt, 'history': self.history,
                'variant': self.variant, 'max_output_tokens': self.max_output_tokens, 'created_at': self.created_at,
                'run_id': self.run_id}


class PendingLlmTask(Exception):
    """A harness model call has no answer yet. Deliberately a plain Exception (not ValueError/TypeError/KeyError and
    no 'timeout'/'connection' text) so repair loops and backoff re-raise it instead of retrying."""

    def __init__(self, task_id, deferred=False):
        self.task_id = task_id
        self.deferred = deferred
        super().__init__(('harness task deferred to the next round: ' if deferred else 'harness task pending: ') + str(task_id))


class PendingTaskRegistry:
    """Thread-safe, insertion-ordered set of pending task ids with their agent."""

    def __init__(self):
        self._lock = threading.Lock()
        self._agents = {}
        self._deferred = 0

    def add(self, id, agent):
        with self._lock:
            self._agents.setdefault(id, agent or 'unknown')

    def note_deferred(self):
        with self._lock:
            self._deferred += 1

    def deferred_count(self):
        with self._lock:
            return self._deferred

    def count(self) -> int:
        with self._lock:
            return len(self._agents)

    def ids(self) -> list[str]:
        with self._lock:
            return list(self._agents)

    def by_agent(self) -> dict[str, list[str]]:
        with self._lock:
            grouped = {}
            for id, agent in self._agents.items():
                grouped.setdefault(agent, []).append(id)
            return grouped

    def clear(self):
        with self._lock:
            self._agents.clear()
            self._deferred = 0


PENDING_REGISTRY = PendingTaskRegistry()


class _RunReferences:
    """Task ids this process read or wrote (hits and misses); flushed to tasks/_runs/<run_id>.json."""

    def __init__(self):
        self._lock = threading.Lock()
        self._ids = set()

    def add(self, id):
        with self._lock:
            self._ids.add(id)

    def ids(self):
        with self._lock:
            return sorted(self._ids)

    def clear(self):
        with self._lock:
            self._ids.clear()


RUN_REFERENCES = _RunReferences()


def default_output_root():
    return Path(setting_text('SEO_OUTPUT_DIR', empty_means_default=True) or Path('context') / 'seo')


def atomic_write_text(path, text):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp = tempfile.mkstemp(dir=path.parent, prefix='.' + path.name + '.', suffix='.tmp')
    try:
        with os.fdopen(handle, 'w', encoding='utf-8') as stream:
            stream.write(text)
        os.replace(temp, path)
    except BaseException:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


class HarnessTaskStore:
    """Task / answer files under `root` (the context/seo output root). root=None: SEO_OUTPUT_DIR, else ./context/seo
    (resolved at each access, so the CLI may set SEO_OUTPUT_DIR after the store is built)."""

    def __init__(self, root=None):
        self._root = Path(root) if root is not None else None

    @property
    def root(self):
        return self._root if self._root is not None else default_output_root()

    @property
    def tasks_dir(self):
        return self.root / 'tasks'

    @property
    def answers_dir(self):
        return self.root / 'answers'

    @property
    def prompts_dir(self):
        return self.tasks_dir / '_prompts'

    @property
    def runs_dir(self):
        return self.tasks_dir / '_runs'

    def task_path(self, id):
        return self.tasks_dir / (id + '.json')

    def answer_path(self, id):
        return self.answers_dir / (id + '.json')

    def read_answer(self, id):
        """The answer as JSON text (parse_json_object handles it), a plain string answer as-is, or None."""
        RUN_REFERENCES.add(id)
        path = self.answer_path(id)
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return None
        answer = data.get('answer') if isinstance(data, dict) and 'answer' in data else data
        if answer is None:
            return None
        return answer if isinstance(answer, str) else json.dumps(answer, ensure_ascii=False)

    def read_task(self, id):
        try:
            return json.loads(self.task_path(id).read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return None

    def write_task(self, task):
        """Atomic and idempotent: the system prompt once under _prompts/, then the task file."""
        RUN_REFERENCES.add(task.id)
        prompt = self.prompts_dir / (task.system_sha + '.md')
        if not prompt.exists():
            atomic_write_text(prompt, task.system)
        atomic_write_text(self.task_path(task.id), json.dumps(task.to_json(), indent=1, ensure_ascii=False))
        return self.task_path(task.id)

    def write_index(self, tasks_dir=None, pending=None):
        """tasks/index.json from PENDING_REGISTRY (or `pending`: {agent: [ids]}); also records this run's referenced
        ids for `tasks prune`. Call at the end of every run (an empty index means nothing is pending)."""
        tasks_dir = Path(tasks_dir) if tasks_dir is not None else self.tasks_dir
        grouped = PENDING_REGISTRY.by_agent() if pending is None else pending
        index = {'protocol': PROTOCOL_VERSION, 'run_id': current_run_id(), 'created_at': utc_now(),
                 'pending_tasks': sum(len(ids) for ids in grouped.values()),
                 'deferred_tasks': PENDING_REGISTRY.deferred_count() if pending is None else 0,
                 'answers_dir': os.path.relpath(self.answers_dir, tasks_dir),
                 'agents': [{'agent': agent, 'ids': ids} for agent, ids in grouped.items()]}
        atomic_write_text(tasks_dir / 'index.json', json.dumps(index, indent=1, ensure_ascii=False))
        self.write_run_record(tasks_dir / '_runs')
        return tasks_dir / 'index.json'

    def write_run_record(self, runs_dir=None):
        runs_dir = Path(runs_dir) if runs_dir is not None else self.runs_dir
        record = {'run_id': current_run_id(), 'created_at': utc_now(), 'ids': RUN_REFERENCES.ids()}
        atomic_write_text(runs_dir / (current_run_id() + '.json'), json.dumps(record))
        return runs_dir / (current_run_id() + '.json')
