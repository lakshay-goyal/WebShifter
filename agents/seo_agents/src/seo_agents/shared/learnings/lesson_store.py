"""Lessons: engine-wide (`agents/seo_agents/learnings/lessons.jsonl`) and per client (`context/seo/learnings.md`).

A lesson (one JSON object, the same schema in both stores):

    {"id": "L-0012", "created": "2026-11-29", "scope": "global" | "client", "check": "hardcoded_content",
     "platform": "hydrogen", "kind": "prompt" | "suppress" | "allowlist" | "threshold",
     "pattern": {"file_glob": "app/locales/**", "literal_kind": "ui_string", "values": [...]}, "prompt": null,
     "evidence": {...}, "hits": 7, "last_fired_run": "...", "runs_since_fired": 0, "status": "active" | "expired"}

The client file is Markdown the owner edits; only its fenced ```json blocks are rules (one lesson or a list each).
`LessonStore.load(client_root)` merges client over global (same `check` + `pattern`, or same `id`), keeps
`status == "active"`, sorts by hits (desc) then runs_since_fired (asc) and keeps SEO_LESSONS_MAX.

`apply_lessons(findings, lessons)` is pure: it drops findings matched by a suppress / allowlist lesson and returns
(kept, suppressed) with each suppressed entry carrying its `lesson_id`. `filter_report(seo_dir)` is the post-step the
pipeline runs over report.json / changes.json after the on-page stage (seo_optimization stays untouched), and
`LessonStore.record_run` does the firing / expiry bookkeeping (SEO_LESSONS_EXPIRE_RUNS without firing -> expired).
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import re
from datetime import date
from pathlib import Path, PurePosixPath
from typing import Any, Iterable

from seo_agents.shared.workflow_support.output_layout import output_root_for
from seo_agents.utils.config import setting_int, setting_text

GLOBAL_LESSONS_PATH = Path(__file__).resolve().parents[4] / 'learnings' / 'lessons.jsonl'
KINDS = ('prompt', 'suppress', 'allowlist', 'threshold')
FILTER_KINDS = ('suppress', 'allowlist')
FENCE = re.compile(r'```json[ \t]*\n(.*?)\n[ \t]*```', re.S)
CLIENT_HEADER = ('# SEO learnings\n\nClient quirks and rules for the SEO engine. Free text is for people; the engine reads\n'
                 'only the fenced `json` blocks (one lesson each). Set `"status": "expired"` to switch a rule off.\n')


# ---------------------------------------------------------------- settings
def lessons_max() -> int:
    return setting_int('SEO_LESSONS_MAX', empty_means_default=True) or 30


def prompt_lessons_max() -> int:
    return setting_int('SEO_LESSONS_PROMPT_MAX', empty_means_default=True) or 8


def expire_runs() -> int:
    return setting_int('SEO_LESSONS_EXPIRE_RUNS', empty_means_default=True) or 20


def rejections_for_lesson() -> int:
    return setting_int('SEO_LESSONS_REJECTIONS', empty_means_default=True) or 3


def global_lessons_path() -> Path:
    chosen = setting_text('SEO_LESSONS_GLOBAL_PATH', empty_means_default=True)
    return Path(chosen).expanduser() if chosen else GLOBAL_LESSONS_PATH


# ---------------------------------------------------------------- parsing
def lesson_key(lesson: dict[str, Any]) -> tuple[str, str]:
    return str(lesson.get('check') or ''), json.dumps(lesson.get('pattern') or {}, sort_keys=True)


def read_global(path: Path) -> list[dict[str, Any]]:
    try:
        text = Path(path).read_text(encoding='utf-8')
    except OSError:
        return []
    lessons = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            value = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(value, dict) and value.get('id'):
            lessons.append({'scope': 'global', **value})
    return lessons


def parse_learnings_md(text: str) -> list[dict[str, Any]]:
    lessons = []
    for block in FENCE.findall(text or ''):
        try:
            value = json.loads(block)
        except json.JSONDecodeError:
            continue
        for item in value if isinstance(value, list) else [value]:
            if isinstance(item, dict) and item.get('id'):
                lessons.append({'scope': 'client', **item})
    return lessons


def read_client(path: Path) -> list[dict[str, Any]]:
    try:
        return parse_learnings_md(Path(path).read_text(encoding='utf-8'))
    except OSError:
        return []


def merge(global_lessons: Iterable[dict], client_lessons: Iterable[dict]) -> list[dict[str, Any]]:
    """Client over global: a client lesson replaces a global one with the same id or the same check + pattern."""
    merged: dict[tuple[str, str], dict[str, Any]] = {}
    for lesson in global_lessons:
        merged[lesson_key(lesson)] = lesson
    for lesson in client_lessons:
        for key, existing in list(merged.items()):
            if existing.get('id') == lesson.get('id'):
                del merged[key]
        merged[lesson_key(lesson)] = lesson
    return list(merged.values())


def ranked_active(lessons: Iterable[dict], limit: int | None = None) -> list[dict[str, Any]]:
    active = [lesson for lesson in lessons if (lesson.get('status') or 'active') == 'active']
    active.sort(key=lambda l: (-int(l.get('hits') or 0), int(l.get('runs_since_fired') or 0), str(l.get('id'))))
    return active[:lessons_max() if limit is None else limit]


# ---------------------------------------------------------------- matching
def glob_regex(glob: str) -> re.Pattern[str]:
    """`**` any depth, `*` / `?` within one segment; a relative glob may match below any leading folders."""
    out, i = '', 0
    while i < len(glob):
        if glob.startswith('**/', i):
            out, i = out + '(?:.*/)?', i + 3
        elif glob.startswith('**', i):
            out, i = out + '.*', i + 2
        elif glob[i] == '*':
            out, i = out + '[^/]*', i + 1
        elif glob[i] == '?':
            out, i = out + '[^/]', i + 1
        else:
            out, i = out + re.escape(glob[i]), i + 1
    prefix = '' if glob.startswith('/') else '(?:.*/)?'
    return re.compile('^' + prefix + out.lstrip('/') + '$')


def file_matches(path: str | None, glob: str | None) -> bool:
    if not glob:
        return True
    if not path:
        return False
    path = str(path).replace('\\', '/')
    while path.startswith('./'):
        path = path[2:]
    return bool(glob_regex(glob).match(path)) or fnmatch.fnmatchcase(path, glob)


def finding_fields(finding: dict[str, Any]) -> dict[str, Any]:
    """check / file / line / literal_kind / text of a finding or a v2 change record."""
    code = finding.get('code') if isinstance(finding.get('code'), dict) else {}
    evidence = finding.get('evidence') if isinstance(finding.get('evidence'), dict) else {}
    target = finding.get('target') if isinstance(finding.get('target'), dict) else {}
    anchor = finding.get('anchor') if isinstance(finding.get('anchor'), dict) else {}
    text_parts = [finding.get(k) for k in ('message', 'value', 'current', 'old_snippet', 'literal')]
    text_parts += [code.get('old_snippet'), evidence.get('current'), evidence.get('literal'), evidence.get('value')]
    return {'check': finding.get('check') or evidence.get('check'),
            'file': finding.get('file') or code.get('file') or target.get('file') or evidence.get('file'),
            'line': finding.get('line') or code.get('line') or anchor.get('line'),
            'literal_kind': finding.get('literal_kind') or evidence.get('literal_kind') or finding.get('kind'),
            'text': ' '.join(str(p) for p in text_parts if isinstance(p, (str, int, float)))}


def check_matches(lesson_check: Any, check: Any) -> bool:
    if not lesson_check or lesson_check == '*':
        return True
    norm = lambda value: str(value or '').replace('-', '_').lower()  # noqa: E731
    return norm(lesson_check) == norm(check)


def lesson_matches(lesson: dict[str, Any], finding: dict[str, Any]) -> bool:
    if lesson.get('kind') not in FILTER_KINDS or (lesson.get('status') or 'active') != 'active':
        return False
    fields = finding_fields(finding)
    if not check_matches(lesson.get('check'), fields['check']):
        return False
    pattern = lesson.get('pattern') if isinstance(lesson.get('pattern'), dict) else {}
    if not file_matches(fields['file'], pattern.get('file_glob')):
        return False
    if pattern.get('literal_kind') and pattern['literal_kind'] != fields['literal_kind']:
        return False
    if pattern.get('line') is not None and str(pattern['line']) != str(fields['line']):
        return False
    if pattern.get('message_regex'):
        try:
            if not re.search(pattern['message_regex'], fields['text']):
                return False
        except re.error:
            return False
    if lesson.get('kind') == 'allowlist':
        values = [str(v) for v in pattern.get('values') or [] if str(v)]
        return any(value in fields['text'] for value in values)
    return True


def apply_lessons(findings: Iterable[dict[str, Any]], lessons: Iterable[dict[str, Any]]
                  ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """(kept findings, suppressed entries). Pure: nothing is read or written. Each suppressed entry is
    {lesson_id, lesson_kind, check, file, line, id?, finding} so a drop stays visible and measurable."""
    lessons = [lesson for lesson in lessons if lesson.get('kind') in FILTER_KINDS]
    kept, suppressed = [], []
    for finding in findings:
        lesson = next((l for l in lessons if lesson_matches(l, finding)), None) if lessons else None
        if lesson is None:
            kept.append(finding)
            continue
        fields = finding_fields(finding)
        entry = {'lesson_id': lesson.get('id'), 'lesson_kind': lesson.get('kind'), 'scope': lesson.get('scope'),
                 'check': fields['check'], 'file': fields['file'], 'line': fields['line'], 'finding': finding}
        if finding.get('id'):
            entry['id'] = finding['id']
        suppressed.append(entry)
    return kept, suppressed


def prompt_lessons_for(label: str | None, lessons: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """The active `prompt` lessons whose check matches the task's agent label ('onpage:title' matches check
    'title' or 'onpage' or 'onpage:title'), at most SEO_LESSONS_PROMPT_MAX."""
    if not label:
        return []
    names = {str(label)} | set(str(label).split(':'))
    picked = [l for l in lessons
              if l.get('kind') == 'prompt' and l.get('prompt') and l.get('check')
              and any(check_matches(l['check'], name) for name in names)]
    return picked[:prompt_lessons_max()]


def prompt_section(lessons: list[dict[str, Any]]) -> str:
    if not lessons:
        return ''
    lines = ['## Lessons for this check', '']
    lines += ['- ' + str(lesson['prompt']).strip() + ' (' + str(lesson.get('id')) + ')' for lesson in lessons]
    return '\n'.join(lines) + '\n\n'


# ---------------------------------------------------------------- the store
class LessonStore:
    """Both stores of one client. `load()` is the read path; the rest is bookkeeping and the CLI."""

    def __init__(self, client_root, *, seo_dir=None, global_path=None):
        self.client_root = Path(client_root)
        self.seo_dir = Path(seo_dir) if seo_dir is not None else output_root_for(self.client_root)
        self.global_path = Path(global_path) if global_path is not None else global_lessons_path()

    @property
    def client_path(self) -> Path:
        return self.seo_dir / 'learnings.md'

    @classmethod
    def load(cls, client_root, *, seo_dir=None, global_path=None, limit=None) -> list[dict[str, Any]]:
        return cls(client_root, seo_dir=seo_dir, global_path=global_path).active(limit=limit)

    def all(self) -> list[dict[str, Any]]:
        return merge(read_global(self.global_path), read_client(self.client_path))

    def active(self, limit=None) -> list[dict[str, Any]]:
        return ranked_active(self.all(), limit)

    def find(self, lesson_id: str) -> dict[str, Any] | None:
        for lesson in read_client(self.client_path) + read_global(self.global_path):
            if lesson.get('id') == lesson_id:
                return lesson
        return None

    # ------------------------------------------------------------ writes
    def update(self, changes: dict[str, dict[str, Any]]) -> None:
        """Apply {lesson id: {field: value}} in place, in whichever store holds the lesson."""
        if not changes:
            return
        self._update_client(changes)
        self._update_global(changes)

    def _update_client(self, changes):
        try:
            text = self.client_path.read_text(encoding='utf-8')
        except OSError:
            return

        def replace(match):
            try:
                value = json.loads(match.group(1))
            except json.JSONDecodeError:
                return match.group(0)
            items = value if isinstance(value, list) else [value]
            hit = False
            for item in items:
                if isinstance(item, dict) and item.get('id') in changes:
                    item.update(changes[item['id']])
                    hit = True
            if not hit:
                return match.group(0)
            body = json.dumps(items if isinstance(value, list) else items[0], indent=2, ensure_ascii=False)
            return '```json\n' + body + '\n```'

        new = FENCE.sub(replace, text)
        if new != text:
            self.client_path.write_text(new, encoding='utf-8')

    def _update_global(self, changes):
        try:
            lines = self.global_path.read_text(encoding='utf-8').splitlines()
        except OSError:
            return
        out, touched = [], False
        for line in lines:
            try:
                value = json.loads(line) if line.strip() else None
            except json.JSONDecodeError:
                value = None
            if isinstance(value, dict) and value.get('id') in changes:
                value.update(changes[value['id']])
                line, touched = json.dumps(value, ensure_ascii=False), True
            out.append(line)
        if touched:
            self.global_path.write_text('\n'.join(out) + '\n', encoding='utf-8')

    def set_status(self, lesson_id: str, status: str) -> dict[str, Any] | None:
        lesson = self.find(lesson_id)
        if lesson is None:
            return None
        fields = {'status': status}
        if status == 'active':
            fields['runs_since_fired'] = 0
        self.update({lesson_id: fields})
        return {**lesson, **fields}

    def add_client_lesson(self, lesson: dict[str, Any], note: str = '') -> dict[str, Any]:
        """Append one lesson as a fenced json block to learnings.md (created with a header when missing)."""
        lesson = {'scope': 'client', **lesson}
        self.client_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            text = self.client_path.read_text(encoding='utf-8')
        except OSError:
            text = CLIENT_HEADER
        block = ('\n' + note.strip() + '\n' if note else '\n') + '\n```json\n' \
            + json.dumps(lesson, indent=2, ensure_ascii=False) + '\n```\n'
        self.client_path.write_text(text.rstrip('\n') + '\n' + block, encoding='utf-8')
        return lesson

    def record_run(self, fired: dict[str, int], run_id: str | None = None,
                   lessons: Iterable[dict[str, Any]] | None = None) -> dict[str, dict[str, Any]]:
        """Firing / expiry: a lesson in `fired` ({id: times it changed an outcome}) gains hits and resets
        runs_since_fired; every other active lesson ages by one run and expires at SEO_LESSONS_EXPIRE_RUNS."""
        changes: dict[str, dict[str, Any]] = {}
        limit = expire_runs()
        for lesson in (self.active() if lessons is None else lessons):
            lid = lesson.get('id')
            if not lid:
                continue
            if fired.get(lid):
                changes[lid] = {'hits': int(lesson.get('hits') or 0) + int(fired[lid]), 'runs_since_fired': 0,
                                'last_fired_run': run_id}
            else:
                runs = int(lesson.get('runs_since_fired') or 0) + 1
                changes[lid] = {'runs_since_fired': runs}
                if runs >= limit:
                    changes[lid]['status'] = 'expired'
        self.update(changes)
        return changes


# ---------------------------------------------------------------- rejections -> client lesson
def file_pattern_of(path: str | None) -> str | None:
    """The folder + extension glob of a file ('app/locales/en.json' -> 'app/locales/*.json')."""
    if not path:
        return None
    pure = PurePosixPath(str(path).replace('\\', '/'))
    name = '*' + pure.suffix if pure.suffix else pure.name
    return (pure.parent / name).as_posix() if str(pure.parent) not in ('', '.') else name


def lesson_id_for(check: str, glob: str) -> str:
    return 'L-C-' + hashlib.sha256((check + '|' + glob).encode('utf-8')).hexdigest()[:8]


def lessons_from_rejections(events: Iterable[dict[str, Any]], existing: Iterable[dict[str, Any]] = (),
                            threshold: int | None = None) -> list[dict[str, Any]]:
    """New client suppress lessons: SEO_LESSONS_REJECTIONS owner `rejected` decisions (latest per change) of one
    check on one file (glob = the file) or one folder + extension (glob = folder/*.ext). Existing lessons with
    the same check + pattern (any status) are not created again."""
    threshold = threshold or rejections_for_lesson()
    latest: dict[str, dict[str, Any]] = {}
    for event in events:
        if event.get('change_id'):
            latest[event['change_id']] = event
    rejected = [e for e in latest.values() if e.get('decision') == 'rejected' and e.get('source') == 'owner'
                and e.get('check') and e.get('file')]
    taken = {lesson_key(l) for l in existing}
    created = []
    for exact in (True, False):
        groups: dict[tuple[str, str], list[dict[str, Any]]] = {}
        for event in rejected:
            glob = str(event['file']) if exact else file_pattern_of(event['file'])
            groups.setdefault((event['check'], glob), []).append(event)
        for (check, glob), group in sorted(groups.items()):
            lesson = {'id': lesson_id_for(check, glob), 'created': date.today().isoformat(), 'scope': 'client',
                      'check': check, 'platform': None, 'kind': 'suppress', 'pattern': {'file_glob': glob},
                      'prompt': None,
                      'evidence': {'feedback': sorted(e['change_id'] for e in group),
                                   'reasons': sorted({str(e['reason']) for e in group if e.get('reason')})},
                      'hits': 0, 'last_fired_run': None, 'runs_since_fired': 0, 'status': 'active'}
            if len(group) < threshold or lesson_key(lesson) in taken:
                continue
            # a folder glob is redundant when the same rejections already made an exact-file lesson
            if not exact and any(c['check'] == check and file_matches(c['pattern']['file_glob'], glob)
                                 and set(c['evidence']['feedback']) >= set(lesson['evidence']['feedback'])
                                 for c in created):
                continue
            taken.add(lesson_key(lesson))
            created.append(lesson)
    return created


# ---------------------------------------------------------------- the report post-step
COUNT_KEYS = ('severity', 'requirement', 'applier', 'status')


def _write_json(path: Path, data: Any) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def filter_report(client_root, seo_dir=None, *, run_id=None, global_path=None) -> dict[str, Any]:
    """Drop the report.json / changes.json changes that an active suppress / allowlist lesson matches, list them
    under report.json `suppressed[]` (with the lesson id) and do the firing / expiry bookkeeping. Returns
    {'lessons': n, 'suppressed': n}. A missing report or no lessons is a no-op."""
    store = LessonStore(client_root, seo_dir=seo_dir, global_path=global_path)
    lessons = store.active()
    if not lessons:
        return {'lessons': 0, 'suppressed': 0}
    report_path = store.seo_dir / 'report.json'
    try:
        report = json.loads(report_path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        return {'lessons': len(lessons), 'suppressed': 0}
    if not isinstance(report, dict):
        return {'lessons': len(lessons), 'suppressed': 0}
    suppressed: list[dict[str, Any]] = [s for s in report.get('suppressed') or [] if isinstance(s, dict)]
    for key in ('changes', 'unlocated'):
        if isinstance(report.get(key), list):
            kept, dropped = apply_lessons(report[key], lessons)
            report[key] = kept
            suppressed += [{**entry, 'list': key} for entry in dropped]
    report['suppressed'] = suppressed
    if isinstance(report.get('counts'), dict) and isinstance(report.get('changes'), list):
        for key in COUNT_KEYS:
            counts: dict[str, int] = {}
            for record in report['changes']:
                value = str(record.get(key))
                counts[value] = counts.get(value, 0) + 1
            report['counts'][key] = counts
    _write_json(report_path, report)
    dropped_ids = {s.get('id') for s in suppressed if s.get('id')}
    changes_path = store.seo_dir / 'changes.json'
    try:
        flat = json.loads(changes_path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        flat = None
    if isinstance(flat, list) and dropped_ids:
        _write_json(changes_path, [c for c in flat if not (isinstance(c, dict) and c.get('id') in dropped_ids)])
    fired: dict[str, int] = {}
    for entry in suppressed:
        if entry.get('lesson_id'):
            fired[entry['lesson_id']] = fired.get(entry['lesson_id'], 0) + 1
    store.record_run(fired, run_id or report.get('run_date'), lessons=lessons)
    return {'lessons': len(lessons), 'suppressed': len(suppressed)}


def prompt_preamble(label: str | None, seo_dir=None) -> str:
    """'## Lessons for this check' + the prompt lessons for the task's agent label, or '' (also on any error)."""
    try:
        root = Path(seo_dir) if seo_dir is not None else output_root_for('.')
        client_root = root.parent.parent if root.parts[-2:] == ('context', 'seo') else root
        lessons = LessonStore(client_root, seo_dir=root).active()
        return prompt_section(prompt_lessons_for(label, lessons))
    except Exception:  # noqa: BLE001 - a lesson file problem must never break a model call
        return ''
