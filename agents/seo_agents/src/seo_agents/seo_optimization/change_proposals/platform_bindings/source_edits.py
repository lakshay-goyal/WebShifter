"""`code{}` blocks (change schema v2) for template-binding changes, read from the client checkout under `root`.

    create_file_code(root, rel, body)   {file, file_sha256 ('' when the file is absent), old_snippet '', new_snippet body}
    replace_line_code(root, rel, pattern, replacement)
                                        the first line matching `pattern` with the match replaced
    insert_code(root, rel, anchor, lines, placement)
                                        the anchor line (first line matching the regex, once in the file) -> the same line
                                        with `lines` inserted after / before it at the anchor's indent; None when the
                                        file or the anchor is missing
    binding_change(...)                 make_change for one of them: applier 'code', requirement 'hardcoded' by default
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

from seo_agents.seo_optimization.change_proposals.page_change_proposals import make_change

CONTEXT_LINES = 3


def read_source(root, rel):
    if not root or not rel:
        return None
    try:
        return (Path(root) / rel).read_text(encoding='utf-8')
    except (OSError, UnicodeDecodeError):
        return None


def file_hash(root, rel):
    try:
        return hashlib.sha256((Path(root) / rel).read_bytes()).hexdigest() if root else ''
    except OSError:
        return ''


def create_file_code(root, rel, body):
    return {'file': rel, 'file_sha256': file_hash(root, rel), 'old_snippet': '', 'new_snippet': body}


def insert_code(root, rel, anchor, lines, placement='after', indent=None):
    """Insert `lines` next to the first line matching `anchor`; that line must occur once in the file."""
    text = read_source(root, rel)
    if text is None:
        return None
    rows = text.replace('\r\n', '\n').split('\n')
    pattern = re.compile(anchor)
    index = next((i for i, row in enumerate(rows) if pattern.search(row)), None)
    if index is None or rows.count(rows[index]) != 1:
        return None
    old = rows[index]
    pad = re.match(r'[ \t]*', old).group(0) if indent is None else indent
    block = '\n'.join(pad + line if line else line for line in lines)
    new = f'{old}\n{block}' if placement == 'after' else f'{block}\n{old}'
    return {'file': rel, 'file_sha256': file_hash(root, rel), 'line': index + 1, 'old_snippet': old, 'new_snippet': new,
            'context_before': '\n'.join(rows[max(0, index - CONTEXT_LINES):index]),
            'context_after': '\n'.join(rows[index + 1:index + 1 + CONTEXT_LINES])}


def replace_line_code(root, rel, pattern, replacement):
    """The first line matching `pattern` (once in the file) with the match replaced; None when absent."""
    text = read_source(root, rel)
    if text is None:
        return None
    rows = text.replace('\r\n', '\n').split('\n')
    regex = re.compile(pattern)
    index = next((i for i, row in enumerate(rows) if regex.search(row)), None)
    if index is None or rows.count(rows[index]) != 1:
        return None
    return {'file': rel, 'file_sha256': file_hash(root, rel), 'line': index + 1, 'old_snippet': rows[index],
            'new_snippet': regex.sub(replacement, rows[index], count=1),
            'context_before': '\n'.join(rows[max(0, index - CONTEXT_LINES):index]),
            'context_after': '\n'.join(rows[index + 1:index + 1 + CONTEXT_LINES])}


def binding_change(ctx, check, field, file, code, *, op, rationale, current=None, value=None, change_id_=None, depends_on=(),
                   impact='medium', confidence=0.85, scope='template', requirement='hardcoded'):
    """A code change of a template binding. Without `code` (no checkout, or the anchor is gone) the change keeps its
    file target unverified, so it needs the owner instead of shipping a guessed edit."""
    target = {'file': file, 'kind': 'add' if op == 'create_file' else 'edit', 'scope': scope,
              'verified': code is not None, 'key': f'file:{file}|{field}'} if file else None
    return make_change(ctx, check, field, current, value if value is not None else (code or {}).get('new_snippet'),
                       op=op, target=target, rationale=rationale[:500], impact=impact, confidence=confidence,
                       depends_on=depends_on, change_id_=change_id_, requirement=requirement, applier='code',
                       code=code)
