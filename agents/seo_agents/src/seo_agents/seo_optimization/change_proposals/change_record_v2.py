"""Change schema v2 (spec C1): the applyable form of a change proposal, as `seo-fix` reads it from `changes.json`.

The schema itself lives in seo_fix/change_schema.py (ChangeRecordV2, JSON_SCHEMA, validate_change); this module only
builds records that validate against it:

    snippet_for(root, target, current, new_text, op)   exact before/after snippet (+3 context lines) and the file SHA-256
    stable_change_id(requirement, field, file, anchor_text, op)   'chg_' + 12 hex, independent of line numbers
    applier_for(change, platform)                       code | admin_migration | platform
    severity_for(change)                                critical | major | minor | info
    change_record_v2(change, page_ids, ...)             one v1 proposal dict -> one v2 record (or None)
    admin_migration_entry(record)                       one entry of context/seo/admin-migration/<run>.json

A v1 proposal keeps its v1 fields for one release; make_change() adds `requirement`, `severity`, `applier`, `admin`,
`asset` and `code` when the check (or the snippet helper) knows them.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re

from seo_agents.seo_fix.change_schema import REQUIREMENTS, SNIPPET_OPS, validate_change

CONTEXT_LINES = 3
SEVERITY_BY_IMPACT = {'high': 'major', 'medium': 'minor', 'low': 'info'}
SEVERITY_RANK = {'critical': 0, 'major': 1, 'minor': 2, 'info': 3}
V1_STATUS_TO_V2 = {'proposed': 'proposed', 'blocked': 'blocked', 'needs_input': 'needs_input'}
CMS_PLATFORM_PATTERNS = (('shopify', re.compile(r'shopify|hydrogen', re.I)), ('wordpress', re.compile(r'wordpress|wp-', re.I)))


# ---------------------------------------------------------------- requirement tags (fallback per check name)
# Re-exported by seo_check_factory next to the run order; lives here because change_proposals sits below the framework.
REQUIREMENT_BY_CHECK = {
    'image_format': 'webp',
    'hardcoded': 'hardcoded',
    'performance': 'speed',
    'link_hygiene': 'links',
    'page_plan': 'content',
    'content_quality': 'content',
    'head_hygiene': 'content',
    'url_structure': 'url',
}


def requirement_for_check(name):
    """The owner requirement (webp | hardcoded | speed | links | content | url | other) a check's changes serve,
    when the check did not tag the change itself."""
    return REQUIREMENT_BY_CHECK.get(name or '', 'other')


# ---------------------------------------------------------------- platform and applier
def client_platform(ctx_or_fingerprint):
    """'shopify' | 'wordpress' | None, from a page context (its `fingerprint`) or a fingerprint dict."""
    facts = ctx_or_fingerprint or {}
    fingerprint = facts.get('fingerprint') if isinstance(facts.get('fingerprint'), dict) else facts
    text = ' '.join(str(fingerprint.get(k) or '') for k in ('primary', 'family', 'name', 'renderer'))
    if not text.strip() and isinstance(facts.get('framework'), (str, dict)):
        text = json.dumps(facts.get('framework'))
    for platform, pattern in CMS_PLATFORM_PATTERNS:
        if pattern.search(text):
            return platform
    return None


def applier_for(change, platform=None):
    """Who applies a change (C1): platform_config -> 'platform'; a CMS-owned value (target kind 'cms', or a `data`
    scope on a Shopify / WordPress client) -> 'admin_migration'; everything else -> 'code'. An explicit `applier`
    passed by the check wins."""
    if change.get('applier'):
        return change['applier']
    if change.get('op') == 'platform_config':
        return 'platform'
    target = change.get('target') or {}
    platform = platform or change.get('client_platform')
    if target.get('kind') == 'cms' or (target.get('scope') == 'data' and platform in ('shopify', 'wordpress')):
        return 'admin_migration'
    return 'code'


def severity_for(change):
    """An explicit severity, else the v1 impact mapped (high -> major, medium -> minor, low -> info)."""
    return change.get('severity') or SEVERITY_BY_IMPACT.get(change.get('impact'), 'minor')


def requirement_for(change):
    """The owner requirement a change serves: the check's explicit tag, else REQUIREMENT_BY_CHECK, else 'other'."""
    if change.get('requirement') in REQUIREMENTS:
        return change['requirement']
    return requirement_for_check(change.get('check'))


# ---------------------------------------------------------------- ids
def normalized_anchor(text):
    return re.sub(r'\s+', ' ', str(text if text is not None else '')).strip()


def stable_change_id(requirement, field, file, anchor_text, op):
    """'chg_' + sha1(requirement|field|file|normalized anchor|op)[:12]: the same change keeps its id when lines move."""
    seed = '|'.join([requirement or 'other', field or '', file or '', normalized_anchor(anchor_text), op or ''])
    return 'chg_' + hashlib.sha1(seed.encode()).hexdigest()[:12]


# ---------------------------------------------------------------- snippets
def _line_offsets(text):
    offsets, position = [0], text.find('\n')
    while position >= 0:
        offsets.append(position + 1)
        position = text.find('\n', position + 1)
    return offsets


def _offset(offsets, text, line, col):
    if not line or line < 1 or line > len(offsets):
        return None
    start = offsets[line - 1]
    end = offsets[line] - 1 if line < len(offsets) else len(text)
    return min(start + max(0, int(col or 0)), end)


def _needles(current):
    """Spellings of `current` as it may appear in source: raw, JSON-escaped, HTML-escaped."""
    if current is None or isinstance(current, (dict, list)):
        return []
    raw = str(current)
    if not raw.strip():
        return []
    out = [raw, json.dumps(raw, ensure_ascii=False)[1:-1], raw.replace('&', '&amp;')]
    return list(dict.fromkeys(n for n in out if n))


def _locate(text, offsets, target, current):
    """(start, end) of the cited span, or None. A full line/col/end_col span wins; else `current` on the cited line;
    else `current` once in the file (JSON pointer targets)."""
    line, col = target.get('line'), target.get('col')
    end_line = target.get('end_line') or line
    if target.get('span_attr') and current not in (None, ''):
        col = None  # the span is a sibling attribute's value: find this attribute's `current` on the line instead
    if line and col is not None and target.get('end_col') is not None:
        start, end = _offset(offsets, text, line, col), _offset(offsets, text, end_line, target['end_col'])
        if start is not None and end is not None and end > start:
            return start, end
    needles = _needles(current)
    if line and 1 <= line <= len(offsets):
        line_start = offsets[line - 1]
        line_end = offsets[line] - 1 if line < len(offsets) else len(text)
        for needle in needles:
            found = text.find(needle, line_start, line_end + 1)
            if found >= 0:
                return found, found + len(needle)
    for needle in needles:
        found = text.find(needle)
        if found >= 0 and text.find(needle, found + 1) < 0:
            return found, found + len(needle)
    return None


def _title_call_span(text, offsets, target, current):
    """(start, end) of a `formatPageTitle("Home", shopName)`-style call on the cited line whose string arguments all
    appear in `current` (the crawled value is the call's rendered output, so no literal span exists); None otherwise."""
    line = target.get('line')
    if not isinstance(current, str) or not line or not 1 <= line <= len(offsets):
        return None
    line_start = offsets[line - 1]
    line_end = offsets[line] - 1 if line < len(offsets) else len(text)
    match = re.search(r'\b[A-Za-z_$][\w$.]*\(', text[line_start:line_end])
    if not match:
        return None
    start, depth, i = line_start + match.start(), 0, line_start + match.end() - 1
    while i < len(text):
        depth += {'(': 1, ')': -1}.get(text[i], 0)
        if depth == 0:
            break
        i += 1
    call = text[start:i + 1]
    literals = re.findall(r'"([^"\\]*)"|\'([^\'\\]*)\'', call)
    literals = [a or b for a, b in literals if a or b]
    if depth or not literals or not all(lit in current for lit in literals):
        return None
    return start, i + 1


def _added_attribute(text, offsets, target, current, new_text, op):
    """((at, at), ' attr="value"') to add an absent attribute right after the cited sibling attribute's value (an
    aria-label next to the link's href); None when this is not such a change or the tag already has the attribute."""
    attr, line, col, end_col = target.get('attr'), target.get('line'), target.get('col'), target.get('end_col')
    if op != 'set_attr' or current not in (None, '') or not target.get('span_attr') or not attr or \
            not isinstance(new_text, str) or not new_text or not line or col is None or end_col is None:
        return None
    end = _offset(offsets, text, target.get('end_line') or line, end_col)
    close = re.match(r'["\']\}?', text[end:]) if end is not None else None
    tag_end = text.find('>', end) if end is not None else -1
    if not close or tag_end < 0 or re.search(r'\s' + re.escape(attr) + r'\s*=', text[text.rfind('<', 0, end):tag_end]):
        return None
    at = end + close.end()
    value = new_text.replace('&', '&amp;').replace('"', '&quot;')
    return (at, at), f' {attr}="{value}"'


def _same_text(span, current):
    if current is None or isinstance(current, (dict, list)):
        return True
    return any(normalized_anchor(span) == normalized_anchor(n) for n in _needles(current)) or \
        normalized_anchor(current) in normalized_anchor(span)


def encode_for_file(value, old_span, file):
    """The replacement text for a span: JSON-escaped when the span sits inside a JSON string."""
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, indent=2)
    text = '' if value is None else str(value)
    if str(file or '').endswith('.json') and old_span and '\\' in json.dumps(text, ensure_ascii=False)[1:-1]:
        return json.dumps(text, ensure_ascii=False)[1:-1]
    return text


def file_sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def snippet_for(root, target, current, new_text, op='set_text', *, html=None, context_lines=CONTEXT_LINES):
    """The `code{}` block of a v2 change for a verified file target, read from the client checkout under `root`:
    {file, file_sha256, line, old_snippet, new_snippet, context_before, context_after}. old_snippet is the whole
    line(s) holding the cited span (widened until it occurs once in the file), new_snippet the same lines with the span
    replaced (set_text / set_attr / set_json), removed (remove) or with `html` inserted after it (insert_node).

    Returns None when there is no readable file; {'mismatch': True, ...} when the span text is not `current`
    (the caller moves the change to needs_input, REFERENCE_PROBLEM)."""
    if not root or not target or not target.get('file'):
        return None
    path = Path(root) / target['file']
    try:
        data = path.read_bytes()
        text = data.decode('utf-8')
    except (OSError, UnicodeDecodeError):
        return None
    if '\r\n' in text:
        text = text.replace('\r\n', '\n')
    offsets = _line_offsets(text)
    added_attr = _added_attribute(text, offsets, target, current, new_text, op)
    span = added_attr[0] if added_attr else _locate(text, offsets, target, current)
    title_call = None
    if span is None and op == 'set_text' and isinstance(new_text, str):
        title_call = span = _title_call_span(text, offsets, target, current)
    if span is None:
        return {'mismatch': True, 'reason': 'cited span not found', 'file': target['file']}
    start, end = span
    old_span = text[start:end]
    if title_call:   # the computed call becomes a string literal holding the new value
        new_text, current = json.dumps(new_text, ensure_ascii=False), None
    if op in ('set_text', 'set_attr', 'set_json', 'remove') and not _same_text(old_span, current):
        return {'mismatch': True, 'reason': 'span text differs from current', 'file': target['file'], 'span': old_span[:200]}
    first = max(i for i, o in enumerate(offsets) if o <= start)
    last = max(i for i, o in enumerate(offsets) if o <= max(start, end - 1))

    def line_block(a, b):
        block_end = offsets[b + 1] - 1 if b + 1 < len(offsets) else len(text)
        return offsets[a], block_end

    a, b = first, last
    block_start, block_end = line_block(a, b)
    while text.count(text[block_start:block_end]) > 1 and (a > 0 or b + 1 < len(offsets)):
        a, b = max(0, a - 1), min(len(offsets) - 1, b + 1)
        block_start, block_end = line_block(a, b)
    old_block = text[block_start:block_end]
    before, after = text[block_start:start], text[end:block_end]
    if op == 'remove':
        attr = target.get('attr')
        opening = re.search(r'\s+' + re.escape(attr) + r'\s*=\s*\{?["\']$', before) if attr else None
        closing = re.match(r'["\']\}?', after) if opening else None
        if closing:  # removing the attribute's whole value: drop ` rel="..."` rather than leave rel=""
            before, after = before[:opening.start()], after[closing.end():]
        new_block = before + after
    elif op == 'insert_node':
        insert = html if html is not None else (new_text if isinstance(new_text, str) else None)
        if not insert:
            return None
        indent = re.match(r'[ \t]*', text[offsets[first]:]).group(0)
        placement = target.get('placement') or 'after'
        new_block = (indent + insert + '\n' + old_block) if placement in ('before', 'prepend') else (old_block + '\n' + indent + insert)
    elif added_attr:
        new_block = before + added_attr[1] + after
    else:
        new_block = before + encode_for_file(new_text, old_span, target['file']) + after
    ctx_start = offsets[max(0, a - context_lines)]
    ctx_end_line = min(len(offsets) - 1, b + context_lines)
    ctx_end = offsets[ctx_end_line + 1] - 1 if ctx_end_line + 1 < len(offsets) else len(text)
    return {'file': target['file'], 'file_sha256': hashlib.sha256(data).hexdigest(), 'line': a + 1,
            'old_snippet': old_block, 'new_snippet': new_block,
            'context_before': text[ctx_start:block_start], 'context_after': text[block_end:ctx_end],
            'span': old_span}


# ---------------------------------------------------------------- v1 -> v2
def _v2_op(change, code):
    op = change.get('op')
    if change.get('v2_op'):
        return change['v2_op']
    if op == 'platform_config':
        return 'platform_config'
    if change.get('applier') == 'admin_migration' and not code:
        return 'admin_value'
    return op if op in SNIPPET_OPS or op in ('create_file', 'convert_asset', 'admin_value') else 'replace_snippet'


def change_record_v2(change, page_ids=(), *, id_by_legacy=None):
    """One v1 proposal -> a v2 record that validates against seo_fix.change_schema, or None when it cannot (a code
    change with no located snippet: it stays in pages/<id>.json and report.json `unlocated`)."""
    code = change.get('code') if isinstance(change.get('code'), dict) and not change['code'].get('mismatch') else None
    applier = applier_for(change)
    requirement = requirement_for(change)
    record = {
        'id': change.get('stable_id') or stable_change_id(requirement, change.get('field'), (code or {}).get('file') or
                                                          (change.get('target') or {}).get('file'),
                                                          (code or {}).get('old_snippet') or change.get('current'), change.get('op')),
        'legacy_id': change.get('id'), 'requirement': requirement, 'severity': severity_for(change), 'applier': applier,
        'op': _v2_op(change, code), 'field': change.get('field') or '',
        'page_ids': sorted(set(page_ids)), 'rationale': change.get('rationale') or change.get('field') or '',
        'status': V1_STATUS_TO_V2.get(change.get('status'), change.get('status') or 'proposed'),
        'check': change.get('check'),
    }
    if code:
        record['code'] = {k: code[k] for k in ('file', 'file_sha256', 'line', 'old_snippet', 'new_snippet',
                                                'context_before', 'context_after') if code.get(k) is not None}
    if isinstance(change.get('admin'), dict):
        record['admin'] = change['admin']
    if isinstance(change.get('asset'), dict):
        record['asset'] = change['asset']
    deps = [(id_by_legacy or {}).get(d, d) for d in change.get('depends_on') or []]
    if deps:
        record['depends_on'] = deps
    evidence = dict(change.get('evidence') or {})
    evidence.update({k: change[k] for k in ('current', 'value', 'target', 'confidence', 'serves', 'blocked_by')
                     if change.get(k) not in (None, [], {})})
    record['evidence'] = json.loads(json.dumps(evidence, default=str))
    if applier == 'platform' and not record.get('code'):
        record['op'] = 'platform_config'
    errors = validate_change({k: v for k, v in record.items() if k != 'check'})
    if errors:
        return None
    return record


def sort_key(record):
    return (SEVERITY_RANK.get(record['severity'], 9), record['requirement'], (record.get('code') or {}).get('file') or '',
            record['id'])


def admin_migration_entry(record):
    """One context/seo/admin-migration/<run>.json entry (format shared by C3, C5, C6): never executed by the agent."""
    admin = record.get('admin') or {}
    entry = {'id': 'mig_' + record['id'][4:], 'change_id': record['id'], 'requirement': record['requirement'],
             'platform': admin.get('platform'), 'resource': admin.get('resource'), 'handle': admin.get('handle'),
             'field': admin.get('field'), 'value': admin.get('value'), 'status': record['status'],
             'depends_on_code': list(record.get('depends_on') or [])}
    for key in ('type', 'id', 'where_in_admin', 'command', 'script'):
        if admin.get(key) is not None:
            entry['admin_' + key if key == 'id' else key] = admin[key]
    return entry
