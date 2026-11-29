"""`context/seo/feedback.jsonl`: append-only decisions on change ids (spec E6).

    {"ts", "run_id", "change_id", "check", "requirement", "file", "line", "branch", "decision", "source", "reason",
     "applied_sha256", "current_sha256", "old_snippet", "new_snippet"}

`decision`: applied | failed | skipped (seo-fix, via `seo-agents verdict --from-fix-run`), accepted | rejected (the
owner, `seo-agents verdict <id> accept|reject`), accepted | edited | reverted (inferred by `reconcile` at the start of
the next `seo-agents local`). `applied_sha256` hashes the whitespace-collapsed `new` snippet. The engine events also
keep the snippets so a later audit (which rewrites report.json) can still reconcile them.

Change records are read as files (report.json / changes.json / fix-ledger.json); this package never imports seo_fix.
"""

from __future__ import annotations

import difflib
import hashlib
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from seo_agents.shared.errors.error_reporting import describe_error
from seo_agents.shared.errors.exceptions import InvalidInputError

DECISIONS = ('applied', 'failed', 'skipped', 'accepted', 'edited', 'rejected', 'reverted')
SOURCES = ('engine', 'host', 'owner', 'inferred')
TERMINAL = ('accepted', 'edited', 'rejected', 'reverted')
EXCERPT_LINES = 20
GIT_TIMEOUT = 30


def normalized_sha256(text: str | None) -> str | None:
    if text is None:
        return None
    return hashlib.sha256(' '.join(str(text).split()).encode('utf-8')).hexdigest()


def collapse(text: str | None) -> str:
    return ' '.join(str(text or '').split())


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


# ---------------------------------------------------------------- change records (read as files)
def _read_json(path: Path) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        return None


def _raw_changes(data: Any) -> list[dict[str, Any]]:
    """The shapes seo-fix reads: a list; {changes|all_changes: [...]}; per-page {pages: [{changes, changes_more}]}."""
    if isinstance(data, list):
        return [c for c in data if isinstance(c, dict)]
    if not isinstance(data, dict):
        return []
    out: list[dict[str, Any]] = []
    for page in data.get('pages') or []:
        if isinstance(page, dict):
            for key in ('all_changes', 'changes', 'changes_more'):
                out += [c for c in page.get(key) or [] if isinstance(c, dict)]
    for key in ('changes', 'all_changes', 'site_changes', 'unlocated', 'suppressed'):
        for item in data.get(key) or []:
            if isinstance(item, dict):
                out.append(item.get('finding') if key == 'suppressed' and isinstance(item.get('finding'), dict)
                           else item)
    return out


def change_summary(raw: dict[str, Any]) -> dict[str, Any]:
    """id / check / requirement / file / line / old / new of a C1 (nested code{}) or A5 (flat) record."""
    code = raw.get('code') if isinstance(raw.get('code'), dict) else {}
    anchor = raw.get('anchor') if isinstance(raw.get('anchor'), dict) else {}
    return {'change_id': raw.get('id'), 'check': raw.get('check'), 'requirement': raw.get('requirement'),
            'file': code.get('file') or raw.get('file'), 'line': code.get('line') or anchor.get('line'),
            'old_snippet': code.get('old_snippet', raw.get('old_snippet')),
            'new_snippet': code.get('new_snippet', raw.get('new_snippet'))}


def known_changes(seo_dir: Path, root: Path | None = None) -> dict[str, dict[str, Any]]:
    """Every change id the run wrote (report.json, changes.json, the fix ledger's report) -> its summary."""
    seo_dir = Path(seo_dir)
    sources = [seo_dir / 'report.json', seo_dir / 'changes.json']
    ledger = _read_json(seo_dir / 'fix-ledger.json')
    if isinstance(ledger, dict) and ledger.get('report'):
        report = Path(str(ledger['report']))
        base = Path(root) if root is not None else seo_dir.parent.parent
        sources.insert(0, report if report.is_absolute() else base / report)
    found: dict[str, dict[str, Any]] = {}
    for source in sources:
        for raw in _raw_changes(_read_json(source)):
            summary = change_summary(raw)
            if summary['change_id']:
                current = found.setdefault(summary['change_id'], {})
                for key, value in summary.items():
                    if current.get(key) is None and value is not None:
                        current[key] = value
    if isinstance(ledger, dict):
        for cid, entry in (ledger.get('changes') or {}).items():
            current = found.setdefault(cid, {'change_id': cid})
            if current.get('file') is None and isinstance(entry, dict) and entry.get('file'):
                current['file'] = entry['file']
    return found


# ---------------------------------------------------------------- git
def git(repo: Path, *args: str) -> subprocess.CompletedProcess | None:
    try:
        return subprocess.run(['git', *args], cwd=repo, capture_output=True, text=True, timeout=GIT_TIMEOUT)
    except (OSError, subprocess.TimeoutExpired):
        return None


def current_branch(repo: Path) -> str | None:
    result = git(repo, 'rev-parse', '--abbrev-ref', 'HEAD')
    return result.stdout.strip() if result is not None and result.returncode == 0 else None


def merged_into_head(repo: Path, branch: str | None, rel: str, new: str) -> bool:
    """The fix branch is merged into HEAD (and HEAD is not the fix branch itself), or HEAD's copy of the file
    already contains the new snippet."""
    head = current_branch(repo)
    if branch and head == branch:
        return False
    if branch:
        result = git(repo, 'merge-base', '--is-ancestor', branch, 'HEAD')
        if result is not None and result.returncode == 0:
            return True
    shown = git(repo, 'show', 'HEAD:' + rel)
    return shown is not None and shown.returncode == 0 and collapse(new) in collapse(shown.stdout)


# ---------------------------------------------------------------- the store
class FeedbackStore:
    def __init__(self, seo_dir):
        self.seo_dir = Path(seo_dir)

    @property
    def path(self) -> Path:
        return self.seo_dir / 'feedback.jsonl'

    @property
    def feedback_dir(self) -> Path:
        return self.seo_dir / 'feedback'

    def append(self, event: dict[str, Any]) -> dict[str, Any]:
        event = {'ts': utc_now(), **{k: v for k, v in event.items() if k != 'ts' or v}}
        if event.get('decision') not in DECISIONS:
            raise InvalidInputError('feedback decision must be one of ' + ', '.join(DECISIONS) + ': '
                                    + repr(event.get('decision')))
        if event.get('source') not in SOURCES:
            raise InvalidInputError('feedback source must be one of ' + ', '.join(SOURCES) + ': '
                                    + repr(event.get('source')))
        if not event.get('change_id'):
            raise InvalidInputError('a feedback event needs a change_id')
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open('a', encoding='utf-8') as handle:
            handle.write(json.dumps(event, ensure_ascii=False) + '\n')
        return event

    def events(self) -> list[dict[str, Any]]:
        try:
            lines = self.path.read_text(encoding='utf-8').splitlines()
        except OSError:
            return []
        out = []
        for line in lines:
            try:
                value = json.loads(line) if line.strip() else None
            except json.JSONDecodeError:
                continue
            if isinstance(value, dict):
                out.append(value)
        return out

    def latest_by_change(self) -> dict[str, dict[str, Any]]:
        latest: dict[str, dict[str, Any]] = {}
        for event in self.events():
            if event.get('change_id'):
                latest[event['change_id']] = event
        return latest

    def acceptance_by_check(self) -> dict[str, dict[str, Any]]:
        """{check: {accepted, edited, rejected, reverted, rate}}; rate = (accepted + 0.5 edited) / decisions."""
        table: dict[str, dict[str, Any]] = {}
        for event in self.latest_by_change().values():
            if event.get('decision') not in TERMINAL:
                continue
            row = table.setdefault(str(event.get('check') or 'unknown'),
                                   {'accepted': 0, 'edited': 0, 'rejected': 0, 'reverted': 0, 'rate': None})
            row[event['decision']] += 1
        for row in table.values():
            total = row['accepted'] + row['edited'] + row['rejected'] + row['reverted']
            row['rate'] = round((row['accepted'] + 0.5 * row['edited']) / total, 4) if total else None
        return table

    def applied_record(self, change_id: str) -> dict[str, Any]:
        """The latest engine `applied` event of a change (it carries the snippets), merged over earlier ones."""
        merged: dict[str, Any] = {}
        for event in self.events():
            if event.get('change_id') == change_id and event.get('decision') == 'applied':
                merged.update({k: v for k, v in event.items() if v is not None})
        return merged

    # ------------------------------------------------------------ inference
    def reconcile(self, repo) -> list[dict[str, Any]]:
        """Infer accepted / reverted / edited for every change whose latest decision is `applied`."""
        repo = Path(repo)
        new_events = []
        for change_id, latest in self.latest_by_change().items():
            if latest.get('decision') != 'applied':
                continue
            record = self.applied_record(change_id)
            event = self.infer(repo, change_id, record)
            if event is not None:
                new_events.append(self.append(event))
        return new_events

    def infer(self, repo: Path, change_id: str, record: dict[str, Any]) -> dict[str, Any] | None:
        rel, new, old = record.get('file'), record.get('new_snippet'), record.get('old_snippet')
        if not rel or new is None:
            return None
        base = {key: record.get(key) for key in ('run_id', 'check', 'requirement', 'file', 'line', 'branch',
                                                  'applied_sha256')}
        base.update({'change_id': change_id, 'source': 'inferred', 'current_sha256': None})
        try:
            text = (repo / rel).read_text(encoding='utf-8', errors='replace')
        except OSError:
            text = ''
        flat = collapse(text)
        if collapse(new) and collapse(new) in flat:
            if merged_into_head(repo, record.get('branch'), rel, new):
                return {**base, 'decision': 'accepted'}
            return None                                     # still pending: applied on an unmerged branch
        if collapse(old) and collapse(old) in flat:
            return {**base, 'decision': 'reverted'}
        excerpt = self.excerpt(text, record.get('line'), new)
        base['current_sha256'] = normalized_sha256(excerpt)
        self.write_diff(change_id, rel, new, excerpt)
        return {**base, 'decision': 'edited', 'diff': (self.feedback_dir / (change_id + '.diff')).name}

    @staticmethod
    def excerpt(text: str, line: Any, new: str) -> str:
        lines = text.splitlines()
        try:
            center = max(int(line) - 1, 0)
        except (TypeError, ValueError):
            first = (new or '').strip().splitlines()[:1]
            matcher = difflib.get_close_matches(first[0], lines, n=1, cutoff=0.3) if first else []
            center = lines.index(matcher[0]) if matcher else 0
        start = max(center - EXCERPT_LINES // 4, 0)
        return '\n'.join(lines[start:start + EXCERPT_LINES])

    def write_diff(self, change_id: str, rel: str, new: str, excerpt: str) -> None:
        self.feedback_dir.mkdir(parents=True, exist_ok=True)
        diff = difflib.unified_diff((new or '').splitlines(), excerpt.splitlines(), fromfile='applied/' + rel,
                                    tofile='current/' + rel, lineterm='')
        (self.feedback_dir / (change_id + '.diff')).write_text('\n'.join(diff) + '\n', encoding='utf-8')

    # ------------------------------------------------------------ lessons
    def learn(self, client_root) -> list[dict[str, Any]]:
        """Three owner rejections of one check + file pattern -> a client suppress lesson in learnings.md."""
        from seo_agents.shared.learnings.lesson_store import LessonStore, lessons_from_rejections
        store = LessonStore(client_root, seo_dir=self.seo_dir)
        created = lessons_from_rejections(self.events(), existing=store.all())
        for lesson in created:
            store.add_client_lesson(lesson, note='Owner rejected `' + str(lesson['check']) + '` on `'
                                    + lesson['pattern']['file_glob'] + '` '
                                    + str(len(lesson['evidence']['feedback'])) + ' times (seo-agents verdict).')
        return created


def reconcile_before_run(root, out) -> list[dict[str, Any]]:
    """The start of `seo-agents local`: infer decisions for applied changes. Never raises; a no-op without
    feedback.jsonl."""
    store = FeedbackStore(out)
    if not store.path.is_file():
        return []
    try:
        events = store.reconcile(root)
        store.learn(root)
        return events
    except Exception as error:  # noqa: BLE001 - feedback inference must never block an audit
        print('seo-agents: feedback reconcile skipped (' + describe_error(error, limit=200) + ')', file=sys.stderr)
        return []
