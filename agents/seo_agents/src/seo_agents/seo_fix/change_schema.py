"""Change schema v2 (spec C1): the record seo-audit writes to `changes.json` / `report.json` and seo-fix applies.

Two spellings are read:

    C1 (canonical)   {"id", "op", "applier", "code": {"file", "file_sha256", "line", "old_snippet", "new_snippet",
                      "context_before", "context_after"}, "admin": {...}, "depends_on", "status", ...}
    A5 (flat)        {"id", "op", "file", "old_snippet", "new_snippet", "anchor": {"line", "before", "after"},
                      "base_sha256", "migration", "status", ...}

`normalize_change` turns either into one `FixChange`. `JSON_SCHEMA` is the C1 schema (with `approved`/`rejected` added
to `status` and `admin_binding` to `op`, per the roadmap's cross-spec notes); `validate_change` checks a record
against it without needing the `jsonschema` package, so the checks engineer can emit and self-validate records.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, NotRequired, TypedDict

SCHEMA_ID = 'seo-change-v2'

REQUIREMENTS = ('webp', 'hardcoded', 'speed', 'links', 'content', 'url', 'other')
SEVERITIES = ('critical', 'major', 'minor', 'info')
APPLIERS = ('code', 'admin_migration', 'platform')
OPS = ('replace_snippet', 'insert_snippet', 'create_file', 'convert_asset', 'admin_binding',
       'set_text', 'set_attr', 'set_json', 'insert_node', 'remove', 'platform_config', 'admin_value')
STATUSES = ('proposed', 'approved', 'rejected', 'blocked', 'needs_input', 'applied', 'stale')
ADMIN_PLATFORMS = ('shopify', 'wordpress')
ID_PATTERN = r'^chg_[0-9a-f]{12}$'

# ops whose code part is an old -> new snippet replacement
SNIPPET_OPS = frozenset({'replace_snippet', 'insert_snippet', 'admin_binding', 'set_text', 'set_attr', 'set_json',
                         'insert_node', 'remove'})


class CodeEdit(TypedDict):
    file: str
    file_sha256: str
    old_snippet: str
    new_snippet: str
    line: NotRequired[int]
    context_before: NotRequired[str]
    context_after: NotRequired[str]


class AdminValue(TypedDict):
    platform: str
    resource: str
    field: str
    value: Any
    handle: NotRequired[str]


class ChangeRecordV2(TypedDict):
    id: str
    requirement: str
    severity: str
    applier: str
    op: str
    field: str
    rationale: str
    status: str
    legacy_id: NotRequired[str]
    page_ids: NotRequired[list[str]]
    code: NotRequired[CodeEdit]
    admin: NotRequired[AdminValue]
    asset: NotRequired[dict[str, Any]]
    depends_on: NotRequired[list[str]]
    evidence: NotRequired[dict[str, Any]]


JSON_SCHEMA: dict[str, Any] = {
    '$id': SCHEMA_ID, 'type': 'object',
    'required': ['id', 'requirement', 'severity', 'applier', 'op', 'field', 'rationale', 'status'],
    'properties': {
        'id': {'type': 'string', 'pattern': ID_PATTERN},
        'legacy_id': {'type': 'string'},
        'requirement': {'enum': list(REQUIREMENTS)},
        'severity': {'enum': list(SEVERITIES)},
        'applier': {'enum': list(APPLIERS)},
        'op': {'enum': list(OPS)},
        'field': {'type': 'string'},
        'page_ids': {'type': 'array', 'items': {'type': 'string'}},
        'code': {'type': 'object', 'required': ['file', 'file_sha256', 'old_snippet', 'new_snippet'], 'properties': {
            'file': {'type': 'string'}, 'file_sha256': {'type': 'string'}, 'line': {'type': 'integer'},
            'old_snippet': {'type': 'string'}, 'new_snippet': {'type': 'string'},
            'context_before': {'type': 'string'}, 'context_after': {'type': 'string'}}},
        'admin': {'type': 'object', 'required': ['platform', 'resource', 'field', 'value'], 'properties': {
            'platform': {'enum': list(ADMIN_PLATFORMS)}, 'resource': {'type': 'string'},
            'handle': {'type': 'string'}, 'field': {'type': 'string'}, 'value': {}}},
        'asset': {'type': 'object', 'required': ['src', 'dest'], 'properties': {
            'src': {'type': 'string'}, 'dest': {'type': 'string'}, 'format': {'enum': ['webp', 'avif']}}},
        'depends_on': {'type': 'array', 'items': {'type': 'string'}},
        'rationale': {'type': 'string'},
        'evidence': {'type': 'object'},
        'status': {'enum': list(STATUSES)},
    },
}

_TYPES = {'string': str, 'object': dict, 'array': list, 'integer': int}


def _check(value: Any, schema: dict[str, Any], path: str, errors: list[str]) -> None:
    kind = schema.get('type')
    if kind:
        ok = isinstance(value, _TYPES[kind]) and not (kind == 'integer' and isinstance(value, bool))
        if not ok:
            errors.append(f'{path}: expected {kind}')
            return
    if 'enum' in schema and value not in schema['enum']:
        errors.append(f'{path}: {value!r} not in {schema["enum"]}')
    if 'pattern' in schema and isinstance(value, str) and not re.match(schema['pattern'], value):
        errors.append(f'{path}: {value!r} does not match {schema["pattern"]}')
    if kind == 'object':
        for key in schema.get('required', []):
            if key not in value:
                errors.append(f'{path}.{key}: required')
        for key, sub in schema.get('properties', {}).items():
            if key in value:
                _check(value[key], sub, f'{path}.{key}', errors)
    if kind == 'array' and 'items' in schema:
        for index, item in enumerate(value):
            _check(item, schema['items'], f'{path}[{index}]', errors)


def validate_change(record: Any) -> list[str]:
    """Errors of one record against the strict C1 schema; empty when it validates."""
    errors: list[str] = []
    _check(record, JSON_SCHEMA, '$', errors)
    if isinstance(record, dict) and record.get('applier') == 'code' and record.get('op') in SNIPPET_OPS \
            and 'code' not in record:
        errors.append('$.code: required for a code change')
    return errors


@dataclass
class FixChange:
    """One change as seo-fix sees it, whichever spelling it was read from."""

    id: str
    op: str
    status: str = 'proposed'
    applier: str = 'code'
    file: str | None = None
    old_snippet: str | None = None
    new_snippet: str | None = None
    anchor_line: int | None = None
    context_before: str = ''
    context_after: str = ''
    file_sha256: str | None = None
    migration: Any = None
    asset: dict[str, Any] = field(default_factory=dict)
    depends_on: list[str] = field(default_factory=list)
    invalid: str | None = None          # set by the loader: the change is refused before it is applied
    raw: dict[str, Any] = field(default_factory=dict, repr=False)

    @property
    def files(self) -> list[str]:
        """Client-relative files this change writes."""
        out = [self.file] if self.file else []
        if self.op == 'convert_asset' and self.asset.get('dest'):
            out.append(self.asset['dest'])
        return out


def _int_or_none(value: Any) -> int | None:
    try:
        return int(value) if value is not None and not isinstance(value, bool) else None
    except (TypeError, ValueError):
        return None


def normalize_change(raw: dict[str, Any]) -> FixChange:
    """Read a C1 (nested `code{}`) or A5 (flat) record into a FixChange."""
    code = raw.get('code') if isinstance(raw.get('code'), dict) else {}
    anchor = raw.get('anchor') if isinstance(raw.get('anchor'), dict) else {}
    target = raw.get('target') if isinstance(raw.get('target'), dict) else {}
    op = str(raw.get('op') or 'replace_snippet')
    applier = str(raw.get('applier') or ('platform' if op == 'platform_config' else 'code'))
    migration = raw.get('migration')
    if migration is None and isinstance(raw.get('admin'), dict):
        migration = {'admin': raw['admin'], 'id': raw.get('id')}
    asset = dict(raw.get('asset') or {})
    for key in ('src', 'dest', 'format'):
        if key in raw and key not in asset:
            asset[key] = raw[key]
    file = code.get('file') or raw.get('file') or target.get('file')
    return FixChange(
        id=str(raw.get('id') or ''),
        op=op,
        status=str(raw.get('status') or 'proposed'),
        applier=applier,
        file=str(file) if file else None,
        old_snippet=code.get('old_snippet', raw.get('old_snippet')),
        new_snippet=code.get('new_snippet', raw.get('new_snippet')),
        anchor_line=_int_or_none(code.get('line', anchor.get('line', target.get('line')))),
        context_before=str(code.get('context_before', anchor.get('before', '')) or ''),
        context_after=str(code.get('context_after', anchor.get('after', '')) or ''),
        file_sha256=code.get('file_sha256') or raw.get('base_sha256') or raw.get('file_sha256'),
        migration=migration,
        asset=asset,
        depends_on=[str(d) for d in raw.get('depends_on') or []],
        raw=raw,
    )
