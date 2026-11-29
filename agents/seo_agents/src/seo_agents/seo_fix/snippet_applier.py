"""Apply one change to the client tree: exact snippet replacement, with a re-anchoring fallback (spec A5).

Order for a snippet change:
  (a) `new_snippet` present and `old_snippet` absent        -> already_applied
  (b) `old_snippet` occurs once                             -> applied, method exact
  (c) it occurs more than once                              -> the occurrence the context lines pin down, else the
                                                               one nearest `anchor.line`; a tie is conflict: ambiguous
  (d) it occurs zero times                                  -> whitespace-insensitive match (method whitespace), then
                                                               the best difflib window of the same line count within
                                                               anchor.line +/- 40, accepted at ratio >= 0.92 with the
                                                               best non-overlapping runner-up >= 0.05 lower (method
                                                               reanchor); otherwise conflict: not-found
When the change carries `file_sha256` (C1) and the file no longer has that hash, only an exact, unique match (with or
without its context lines) is applied; anything else is `stale`.

Before every write the current bytes are copied to `context/seo/fix-backups/<run>/<change>/<file>` (the pre-image);
writes go through a temp file and `os.replace`, keeping the file mode and its newline style.
"""

from __future__ import annotations

import difflib
import hashlib
import json
import os
import re
import tempfile
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable

from seo_agents.seo_fix import _runner
from seo_agents.seo_fix.change_schema import FixChange
from seo_agents.seo_fix.paths import FixPaths

REANCHOR_WINDOW = 40
REANCHOR_MIN_RATIO = 0.92
REANCHOR_MIN_MARGIN = 0.05
REANCHOR_MAX_LINES = 20_000
ENCODER_TIMEOUT = 120
OK_STATUSES = frozenset({'applied', 'already_applied'})


@dataclass
class ApplyOutcome:
    status: str                      # applied | already_applied | conflict | stale | skipped
    method: str | None = None        # exact | context | anchor | whitespace | reanchor | create | encode | admin_migration
    reason: str | None = None
    ratio: float | None = None
    file: str | None = None
    backup: str | None = None
    migration: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {k: v for k, v in asdict(self).items() if v is not None}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def safe_name(change_id: str) -> str:
    return re.sub(r'[^A-Za-z0-9._-]+', '_', change_id).strip('._') or 'change'


def atomic_write(path: Path, data: bytes, mode: int | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if mode is None and path.exists():
        mode = path.stat().st_mode & 0o7777
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=f'.{path.name}.', suffix='.seofix')
    try:
        with os.fdopen(fd, 'wb') as handle:
            handle.write(data)
        if mode is not None:
            os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def _line_of(text: str, offset: int) -> int:
    return text.count('\n', 0, offset) + 1


def _pick_nearest(text: str, spans: list[tuple[int, int]], anchor: int | None) -> tuple[int, int] | None | str:
    """The span nearest the anchor line; 'ambiguous' on a tie or without an anchor."""
    if anchor is None:
        return 'ambiguous'
    scored = sorted((abs(_line_of(text, s) - anchor), s, e) for s, e in spans)
    if len(scored) > 1 and scored[0][0] == scored[1][0]:
        return 'ambiguous'
    return scored[0][1], scored[0][2]


def _spans(text: str, needle: str) -> list[tuple[int, int]]:
    out, start = [], 0
    while needle:
        index = text.find(needle, start)
        if index < 0:
            break
        out.append((index, index + len(needle)))
        start = index + len(needle)
    return out


def _reanchor(text: str, old: str, anchor: int | None) -> tuple[tuple[int, int] | None, float | None, str]:
    """Best fuzzy window: ((start, end) offsets, ratio, reason)."""
    lines = text.split('\n')
    old_body = old.strip('\n')
    n = old_body.count('\n') + 1
    if len(lines) > REANCHOR_MAX_LINES or n > len(lines):
        return None, None, 'not-found'
    if anchor is not None:
        lo = max(0, anchor - 1 - REANCHOR_WINDOW)
        hi = min(len(lines) - n, anchor - 1 + REANCHOR_WINDOW)
    else:
        lo, hi = 0, len(lines) - n
    scored: list[tuple[float, int]] = []
    for i in range(lo, hi + 1):
        window = '\n'.join(lines[i:i + n])
        matcher = difflib.SequenceMatcher(None, window, old_body, autojunk=False)
        if matcher.real_quick_ratio() < REANCHOR_MIN_RATIO - REANCHOR_MIN_MARGIN:
            continue
        scored.append((matcher.ratio(), i))
    if not scored:
        return None, None, 'not-found'
    scored.sort(key=lambda t: (-t[0], t[1]))
    best, best_i = scored[0]
    runner = max((r for r, i in scored[1:] if i + n <= best_i or i >= best_i + n), default=0.0)
    if best < REANCHOR_MIN_RATIO:
        return None, round(best, 4), 'not-found'
    if best - runner < REANCHOR_MIN_MARGIN:
        return None, round(best, 4), 'ambiguous'
    start = sum(len(line) + 1 for line in lines[:best_i])
    end = start + len('\n'.join(lines[best_i:best_i + n]))
    return (start, end), round(best, 4), ''


class SnippetApplier:
    """Applies changes one at a time and remembers each change's pre-image so it can be restored."""

    def __init__(self, paths: FixPaths, run_id: str, *, dirty_at_start: list[str] | tuple[str, ...] = (),
                 dry_run: bool = False, runner: Callable[..., _runner.CmdResult] | None = None) -> None:
        self.paths = paths
        self.run_id = run_id
        self.dirty = set(dirty_at_start)
        self.dry_run = dry_run
        self.runner = runner or _runner.run
        self.initial_sha: dict[str, str] = {}
        # change id -> [(client-relative file, backup path or None when the file did not exist)]
        self.preimages: dict[str, list[tuple[str, Path | None]]] = {}
        # dry run only: client-relative file -> (bytes before the run or None, proposed bytes or None for binary)
        self.proposed: dict[str, tuple[bytes | None, bytes | None]] = {}

    # ----------------------------------------------------------------- public
    def apply(self, change: FixChange) -> ApplyOutcome:
        if change.invalid:
            return ApplyOutcome('conflict', reason=change.invalid, file=change.file)
        if change.applier == 'platform' or change.op == 'platform_config':
            return ApplyOutcome('skipped', reason='platform', file=change.file)
        for rel in change.files:
            if rel in self.dirty:
                return ApplyOutcome('conflict', reason='dirty-file', file=rel)
        if change.op == 'convert_asset':
            return self._convert(change)
        if change.op == 'create_file':
            return self._create(change)
        if change.applier == 'admin_migration' and not (change.file and change.old_snippet is not None):
            return ApplyOutcome('applied', method='admin_migration', migration=self._write_migration(change))
        outcome = self._replace(change)
        if outcome.status in OK_STATUSES and (change.op == 'admin_binding' or change.migration is not None):
            outcome.migration = self._write_migration(change)
        return outcome

    def restore(self, change_id: str) -> None:
        """Put back the pre-image this change saved (delete the file if it did not exist)."""
        for rel, backup in self.preimages.get(change_id, []):
            target = self.paths.root / rel
            if backup is None:
                if target.exists():
                    target.unlink()
            else:
                atomic_write(target, backup.read_bytes(), backup.stat().st_mode & 0o7777)

    def proposed_diff_stat(self) -> str:
        """A `git diff --stat`-style summary line of what a dry run would change (empty when nothing)."""
        if not self.proposed:
            return ''
        added = removed = 0
        for before, after in self.proposed.values():
            if after is None:
                continue                     # binary output (encoded asset): counted as a file, no lines
            old = (before or b'').decode('utf-8', 'replace').splitlines()
            new = after.decode('utf-8', 'replace').splitlines()
            for line in difflib.ndiff(old, new):
                if line.startswith('+ '):
                    added += 1
                elif line.startswith('- '):
                    removed += 1
        n = len(self.proposed)
        parts = [f'{n} file{"s" if n != 1 else ""} changed']
        if added:
            parts.append(f'{added} insertion{"s" if added != 1 else ""}(+)')
        if removed:
            parts.append(f'{removed} deletion{"s" if removed != 1 else ""}(-)')
        return ', '.join(parts)

    # ---------------------------------------------------------------- helpers
    def _current_bytes(self, rel: str) -> bytes:
        """The file as this run sees it: in a dry run, earlier proposed edits are layered over the disk bytes."""
        proposed = self.proposed.get(rel)
        if proposed is not None and proposed[1] is not None:
            return proposed[1]
        return (self.paths.root / rel).read_bytes()

    def _backup(self, change: FixChange, rel: str) -> str | None:
        if self.dry_run:
            return None
        source = self.paths.root / rel
        if not source.exists():
            self.preimages.setdefault(change.id, []).append((rel, None))
            return None
        dest = self.paths.backups(self.run_id) / safe_name(change.id) / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(source.read_bytes())
        os.chmod(dest, source.stat().st_mode & 0o7777)
        self.preimages.setdefault(change.id, []).append((rel, dest))
        return self.paths.rel(dest)

    def _write(self, change: FixChange, rel: str, data: bytes) -> str | None:
        self.preimages.pop(change.id, None)
        backup = self._backup(change, rel)
        if self.dry_run:
            before = self.proposed[rel][0] if rel in self.proposed else (
                (self.paths.root / rel).read_bytes() if (self.paths.root / rel).is_file() else None)
            self.proposed[rel] = (before, data)
        else:
            atomic_write(self.paths.root / rel, data)
        return backup

    def _write_migration(self, change: FixChange) -> str | None:
        target = self.paths.admin_migration / f'{self.run_id}-{safe_name(change.id)}.json'
        payload = {'change_id': change.id, 'run_id': self.run_id, 'executed': False,
                   'migration': change.migration if change.migration is not None else change.raw.get('admin')}
        if not self.dry_run:
            atomic_write(target, (json.dumps(payload, indent=2, ensure_ascii=False) + '\n').encode())
        return self.paths.rel(target)

    def _replace(self, change: FixChange) -> ApplyOutcome:
        rel = change.file or ''
        path = self.paths.root / rel
        if not path.is_file():
            return ApplyOutcome('conflict', reason='missing-file', file=rel)
        if not change.old_snippet or change.new_snippet is None:
            return ApplyOutcome('conflict', reason='no-snippet', file=rel)
        data = self._current_bytes(rel)
        try:
            raw_text = data.decode('utf-8')
        except UnicodeDecodeError:
            return ApplyOutcome('conflict', reason='not-text', file=rel)
        crlf = '\r\n' in raw_text
        text = raw_text.replace('\r\n', '\n')
        old = change.old_snippet.replace('\r\n', '\n')
        new = change.new_snippet.replace('\r\n', '\n')
        base_sha = self.initial_sha.setdefault(rel, sha256_bytes(data))
        stale_mode = bool(change.file_sha256) and change.file_sha256 != base_sha

        spans = _spans(text, old)
        if new and new in text and not spans:
            return ApplyOutcome('already_applied', file=rel)
        context = change.context_before.replace('\r\n', '\n') + old + change.context_after.replace('\r\n', '\n')
        ctx_spans = _spans(text, context) if context != old else []
        span: tuple[int, int] | None = None
        method, ratio = 'exact', None
        if len(spans) == 1:
            span = spans[0]
        elif len(ctx_spans) == 1:
            offset = ctx_spans[0][0] + len(change.context_before.replace('\r\n', '\n'))
            span, method = (offset, offset + len(old)), 'context'
        elif stale_mode:
            return ApplyOutcome('stale', reason='file-changed', file=rel)
        elif spans:
            picked = _pick_nearest(text, spans, change.anchor_line)
            if picked == 'ambiguous':
                return ApplyOutcome('conflict', reason='ambiguous', file=rel)
            span, method = picked, 'anchor'
        else:
            tokens = old.split()
            pattern = r'\s+'.join(re.escape(t) for t in tokens)
            matches = [(m.start(), m.end()) for m in re.finditer(pattern, text)] if tokens else []
            if len(matches) == 1:
                span, method = matches[0], 'whitespace'
            elif matches:
                picked = _pick_nearest(text, matches, change.anchor_line)
                if picked == 'ambiguous':
                    return ApplyOutcome('conflict', reason='ambiguous', file=rel)
                span, method = picked, 'whitespace'
            else:
                found, ratio, reason = _reanchor(text, old, change.anchor_line)
                if found is None:
                    return ApplyOutcome('conflict', reason=reason, ratio=ratio, file=rel)
                span, method = found, 'reanchor'
                old_body = old.strip('\n')
                new = new.strip('\n') if old_body != old else new
        assert span is not None
        updated = text[:span[0]] + new + text[span[1]:]
        if crlf:
            updated = updated.replace('\n', '\r\n')
        backup = self._write(change, rel, updated.encode('utf-8'))
        return ApplyOutcome('applied', method=method, ratio=ratio, file=rel, backup=backup)

    def _create(self, change: FixChange) -> ApplyOutcome:
        rel = change.file or ''
        path = self.paths.root / rel
        content = (change.new_snippet or '').encode('utf-8')
        if path.exists():
            if path.is_file() and path.read_bytes() == content:
                return ApplyOutcome('already_applied', file=rel)
            return ApplyOutcome('conflict', reason='exists', file=rel)
        backup = self._write(change, rel, content)
        return ApplyOutcome('applied', method='create', file=rel, backup=backup)

    def _convert(self, change: FixChange) -> ApplyOutcome:
        src = change.asset.get('src') or change.file
        if not src:
            return ApplyOutcome('conflict', reason='no-file')
        fmt = change.asset.get('format') or (Path(change.asset['dest']).suffix.lstrip('.')
                                             if change.asset.get('dest') else 'webp')
        dest = change.asset.get('dest') or str(Path(src).with_suffix(f'.{fmt}'))
        if (self.paths.root / dest).exists():
            return ApplyOutcome('already_applied', file=dest)
        if not (self.paths.root / src).is_file():
            return ApplyOutcome('conflict', reason='missing-file', file=src)
        if fmt == 'avif':
            argv = ['avifenc', src, dest]
        else:
            argv = ['cwebp', '-quiet', '-q', '82', src, '-o', dest]
        if self.dry_run:
            self.proposed[dest] = (None, None)
            return ApplyOutcome('applied', method='encode', file=dest)
        self.preimages[change.id] = [(dest, None)]
        result = self.runner(argv, cwd=self.paths.root, timeout=ENCODER_TIMEOUT)
        if result.unavailable:
            return ApplyOutcome('skipped', reason='no-encoder', file=dest)
        if not result.ok:
            self.restore(change.id)
            return ApplyOutcome('conflict', reason='encoder-failed', file=dest)
        return ApplyOutcome('applied', method='encode', file=dest)
