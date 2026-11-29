"""Builders for C1 change records (seo_fix/change_schema.py) used by the site-level D checks.

Every builder returns a record that `validate_change` accepts (it is checked here, so a bad record fails loudly in the
check that made it, not in seo-fix). Ids are `chg_<12 hex>` derived from the rule and its target, so a rerun on the
same source gives the same id.

    code_change(...)        replace_snippet / insert_snippet / insert_node / set_attr on one client file
    create_file_change(...) a new client file (old_snippet '', new_snippet = the whole file)
    admin_change(...)       admin_migration record (written under context/seo/admin-migration/, never applied live)
    snippet_at(text, snippet)  1-based line of a unique snippet, or None
    write_changes(path, records)  {"schema", "changes": [...]} JSON file
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from seo_agents.seo_fix.change_schema import SCHEMA_ID, validate_change


def change_id(*parts) -> str:
    return 'chg_' + hashlib.sha256('\x1f'.join(str(p) for p in parts).encode('utf-8')).hexdigest()[:12]


def file_sha256(path) -> str:
    try:
        return hashlib.sha256(Path(path).read_bytes()).hexdigest()
    except OSError:
        return ''


def snippet_at(text: str, snippet: str):
    """1-based line where `snippet` starts when it occurs exactly once, else None."""
    if not snippet or text.count(snippet) != 1:
        return None
    return text[:text.index(snippet)].count('\n') + 1


def _checked(record):
    errors = validate_change(record)
    if errors:
        raise ValueError(f'invalid change record {record.get("id")}: {errors}')
    return record


def code_change(*, rule, repo_root, file, old_snippet, new_snippet, rationale, requirement='speed', severity='minor',
                op='replace_snippet', field='source', page_ids=None, evidence=None, depends_on=None, status='proposed'):
    """A code edit of `file` (client-relative). The old snippet must occur in the file (the caller checked it)."""
    path = Path(repo_root) / file
    text = path.read_text(encoding='utf-8', errors='replace') if path.is_file() else ''
    code = {'file': str(file), 'file_sha256': file_sha256(path), 'old_snippet': old_snippet, 'new_snippet': new_snippet}
    line = snippet_at(text, old_snippet)
    if line:
        code['line'] = line
    record = {'id': change_id(rule, file, old_snippet, new_snippet), 'requirement': requirement, 'severity': severity,
              'applier': 'code', 'op': op, 'field': field, 'rationale': rationale, 'status': status, 'code': code,
              'evidence': {'rule': rule, **(evidence or {})}}
    if page_ids:
        record['page_ids'] = list(page_ids)
    if depends_on:
        record['depends_on'] = list(depends_on)
    return _checked(record)


def create_file_change(*, rule, file, content, rationale, requirement='other', severity='major', field='file',
                       evidence=None, depends_on=None):
    record = {'id': change_id(rule, 'create', file), 'requirement': requirement, 'severity': severity, 'applier': 'code',
              'op': 'create_file', 'field': field, 'rationale': rationale, 'status': 'proposed',
              'code': {'file': str(file), 'file_sha256': '', 'old_snippet': '', 'new_snippet': content},
              'evidence': {'rule': rule, **(evidence or {})}}
    if depends_on:
        record['depends_on'] = list(depends_on)
    return _checked(record)


def admin_change(*, rule, platform, resource, field, value, rationale, handle=None, requirement='other',
                 severity='minor', status='proposed', evidence=None):
    admin = {'platform': platform, 'resource': resource, 'field': field, 'value': value}
    if handle:
        admin['handle'] = handle
    record = {'id': change_id(rule, platform, resource, handle, field, json.dumps(value, sort_keys=True, default=str)),
              'requirement': requirement, 'severity': severity, 'applier': 'admin_migration', 'op': 'admin_value',
              'field': field, 'rationale': rationale, 'status': status, 'admin': admin,
              'evidence': {'rule': rule, **(evidence or {})}}
    return _checked(record)


def write_changes(path, records, **extra):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {'schema': SCHEMA_ID, **extra, 'changes': list(records)}
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    return path
