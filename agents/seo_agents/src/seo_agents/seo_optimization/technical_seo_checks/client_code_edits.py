"""Exact edits on a client checkout for the deterministic checks that propose C1 `code` changes (image_format,
url_structure): read a file, cut a unique old -> new snippet with its SHA-256, and grep the source for a name.

    read_client_file(root, rel)          text or None (missing, binary or too large)
    code_edit(root, rel, old, new)       C1 code{} {file, file_sha256, line, old_snippet, new_snippet} or None
    line_edit(root, rel, line, new)      code{} replacing one line (widened until it is unique in the file)
    grep_source(root, needle)            [(rel, 1-based line, line text)] over the client's source files
    client_platform_of(ctx)              'shopify' | 'wordpress' | None (fingerprint first, then the checkout layout)
    change_target(key, file=None, ...)   a verified, page-independent target for make_change
"""

from __future__ import annotations

import os
from pathlib import Path

from seo_agents.seo_optimization.change_proposals import change_record_v2

SKIP_DIRS = frozenset({'node_modules', 'dist', 'build', '.git', '.turbo', '.cache', 'vendor', 'context', '.react-router',
                       '.next', 'coverage', 'prototype-catalog', '__pycache__'})
GENERATED_DIRS = ('wordpress/site/web/app/mu-plugins/agency',)  # written by `bun bin/agency.mjs sync` from modules/
SOURCE_SUFFIXES = ('.tsx', '.ts', '.jsx', '.js', '.mjs', '.css', '.scss', '.php', '.json', '.html', '.liquid', '.vue',
                   '.astro', '.svelte', '.md', '.mdx')
MAX_FILE_BYTES = 400_000


def read_client_file(root, rel):
    if not root or not rel:
        return None
    path = Path(root) / rel
    try:
        if not path.is_file() or path.stat().st_size > MAX_FILE_BYTES:
            return None
        return path.read_text(encoding='utf-8')
    except (OSError, UnicodeDecodeError):
        return None


def code_edit(root, rel, old, new):
    """The code{} block replacing `old` (which must occur exactly once in the file) by `new`; None otherwise."""
    text = read_client_file(root, rel)
    if text is None or not old or text.count(old) != 1 or old == new:
        return None
    return {'file': rel, 'file_sha256': change_record_v2.file_sha256(Path(root) / rel),
            'line': text[:text.index(old)].count('\n') + 1, 'old_snippet': old, 'new_snippet': new}


def unique_line_block(text, line):
    """(first, last) 0-based line indexes around `line` (1-based), widened until the block occurs once in `text`."""
    lines = text.split('\n')
    a = b = line - 1
    while text.count('\n'.join(lines[a:b + 1])) > 1 and (a > 0 or b + 1 < len(lines)):
        a, b = max(0, a - 1), min(len(lines) - 1, b + 1)
    return a, b


def line_edit(root, rel, line, replace):
    """code{} for the block around `line` with `replace(block_text)` applied; None when nothing changes."""
    text = read_client_file(root, rel)
    if text is None:
        return None
    lines = text.split('\n')
    if not 1 <= line <= len(lines):
        return None
    a, b = unique_line_block(text, line)
    old = '\n'.join(lines[a:b + 1])
    return code_edit(root, rel, old, replace(old))


def is_generated(rel):
    return any(rel == d or rel.startswith(d + '/') for d in GENERATED_DIRS)


def source_files(root, suffixes=SOURCE_SUFFIXES):
    """Client-relative paths of the source files under `root` (dependency, build, generated and context dirs skipped)."""
    if not root or not Path(root).is_dir():
        return []
    out = []
    for current, dirs, files in os.walk(root):
        rel_dir = os.path.relpath(current, root)
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith('.')
                         and not is_generated(os.path.normpath(os.path.join(rel_dir, d))))
        for name in sorted(files):
            if name.endswith(suffixes):
                out.append(os.path.normpath(os.path.join(rel_dir, name)))
    return out


def grep_source(root, needle, files=None):
    """`grep -rn needle` over the client's source files: [(rel, line, text)]."""
    hits = []
    for rel in files if files is not None else source_files(root):
        text = read_client_file(root, rel)
        if text is None or needle not in text:
            continue
        for number, line_text in enumerate(text.split('\n'), 1):
            if needle in line_text:
                hits.append((rel, number, line_text))
    return hits


def client_platform_of(ctx):
    platform = change_record_v2.client_platform(ctx)
    if platform:
        return platform
    root = (ctx or {}).get('repo_root')
    if not root:
        return None
    root = Path(root)
    if ((root / 'agency.config.json').is_file() and (root / 'modules').is_dir()) or (root / 'wp-content').is_dir():
        return 'wordpress'
    return 'shopify' if hydrogen_app_dirs(root) else None


def hydrogen_app_dirs(root):
    """Client-relative `app/` dirs of the Hydrogen (React Router) apps: an app/routes.ts whose package uses Hydrogen."""
    if not root:
        return []
    root = Path(root)
    out = []
    for routes in sorted(root.glob('apps/*/app/routes.ts')) + [root / 'app' / 'routes.ts']:
        package = read_client_file(root, os.path.relpath(routes.parent.parent / 'package.json', root)) or ''
        if routes.is_file() and '@shopify/hydrogen' in package:
            out.append(os.path.relpath(routes.parent, root))
    return out


def change_target(key, file=None, *, line=None, kind='literal', scope='template'):
    """A verified edit location shared by every page (scope 'template' gives make_change a page-independent id)."""
    target = {'key': key, 'kind': kind, 'scope': scope, 'verified': True, 'confidence': 0.9}
    if file:
        target['file'] = file
    if line:
        target['line'] = line
    return target
