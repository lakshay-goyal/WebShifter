"""Read the approved changes from `context/seo/report.json` (or a C1 `changes.json`).

Accepted shapes: a list of changes; `{"changes": [...]}`; `{"all_changes": [...]}`; and per-page
`{"pages": [{"changes": [...], "changes_more": [...]}], "site_changes": [...]}`. Each record may use the C1 nested
`code{}` form or A5's flat fields (see change_schema.normalize_change).
"""

from __future__ import annotations

import json
from pathlib import Path, PurePosixPath
from typing import Any

from seo_agents.seo_fix.change_schema import FixChange, normalize_change

FORBIDDEN_PARTS = ('.git', 'node_modules')
FORBIDDEN_PREFIX = ('context', 'seo')


class InvalidReport(ValueError):
    """The report is missing or unreadable (exit 2)."""


def unsafe_path_reason(root: Path, rel: str | None) -> str | None:
    """Why `rel` may not be written by seo-fix, or None when it is safe."""
    if not rel:
        return 'no-file'
    pure = PurePosixPath(rel.replace('\\', '/'))
    if pure.is_absolute():
        return 'outside-root'
    root = Path(root).resolve()
    resolved = (root / pure).resolve()
    try:
        parts = resolved.relative_to(root).parts
    except ValueError:
        return 'outside-root'
    if any(p in FORBIDDEN_PARTS for p in parts):
        return 'forbidden-path'
    if tuple(parts[:2]) == FORBIDDEN_PREFIX:
        return 'forbidden-path'
    return None


def _raw_changes(data: Any) -> list[dict[str, Any]]:
    if isinstance(data, list):
        return [c for c in data if isinstance(c, dict)]
    if not isinstance(data, dict):
        return []
    for key in ('changes', 'all_changes'):
        if isinstance(data.get(key), list) and 'pages' not in data:
            return [c for c in data[key] if isinstance(c, dict)]
    out: list[dict[str, Any]] = []
    for page in data.get('pages') or []:
        if isinstance(page, dict):
            for key in ('all_changes',) if 'all_changes' in page else ('changes', 'changes_more'):
                out += [c for c in page.get(key) or [] if isinstance(c, dict)]
    for key in ('site_changes', 'changes'):
        out += [c for c in data.get(key) or [] if isinstance(c, dict)]
    return out


def sort_changes(changes: list[FixChange]) -> list[FixChange]:
    """By file, then descending anchor line, so an earlier edit never shifts a later anchor in the same file."""
    return sorted(changes, key=lambda c: (c.file or '', -(c.anchor_line or 0), c.id))


def load_approved_changes(report_path: Path | str, only: list[str] | None = None,
                          root: Path | None = None) -> list[FixChange]:
    """The changes to apply: `status == 'approved'`, or exactly the `only` ids when given.

    With `root`, a change whose path resolves outside the root or into `.git/`, `node_modules/` or `context/seo/`
    is kept but marked `invalid` so the run records it as a conflict instead of writing it.
    """
    path = Path(report_path)
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except FileNotFoundError as exc:
        raise InvalidReport(f'report not found: {path}') from exc
    except (OSError, json.JSONDecodeError) as exc:
        raise InvalidReport(f'report unreadable: {path}: {exc}') from exc
    wanted = set(only) if only else None
    seen: set[str] = set()
    picked: list[FixChange] = []
    for raw in _raw_changes(data):
        change = normalize_change(raw)
        if not change.id or change.id in seen:
            continue
        if wanted is not None:
            if change.id not in wanted:
                continue
            change.status = 'approved'
        elif change.status != 'approved':
            continue
        seen.add(change.id)
        if root is not None and change.applier != 'platform':
            for rel in change.files or ([None] if change.op != 'convert_asset' and change.applier == 'code' else []):
                reason = unsafe_path_reason(root, rel)
                if reason:
                    change.invalid = reason
                    break
            if change.op == 'convert_asset' and change.asset.get('src'):
                change.invalid = change.invalid or (
                    'outside-root' if unsafe_path_reason(root, change.asset['src']) == 'outside-root' else None)
        picked.append(change)
    return sort_changes(picked)
