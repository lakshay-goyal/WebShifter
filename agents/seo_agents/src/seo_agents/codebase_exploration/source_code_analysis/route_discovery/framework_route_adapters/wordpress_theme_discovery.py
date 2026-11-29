"""Repo-wide WordPress theme discovery: which directories are themes and which one the site actually runs.

    wordpress_theme_roots(files, paths)  [{root, kind: 'block'|'classic', active, evidence}], active first
    compose_theme_mounts(files)          {repo theme dir: container themes path} from compose bind mounts

A theme root is a directory holding `style.css` with `Theme Name:` and/or `theme.json` plus `templates/` (block) or
top-level PHP templates (classic). A compose volume that mounts the directory onto `*/themes/<name>` marks the theme as
the active one; otherwise the only theme with templates is active. Bundled default themes (twentytwenty*) inside a
WordPress install (`web/app/themes`, `wp-content/themes`) are never active when another theme exists.
"""

from __future__ import annotations

import posixpath
import re
from pathlib import PurePosixPath


COMPOSE_FILE = re.compile(r'(?:^|/)(?:docker-)?compose(?:\.[\w-]+)?\.ya?ml$')
COMPOSE_VOLUME = re.compile(r'''(?m)^\s*-\s*['"]?(\.{1,2}/[^:'"\s]+|[\w./-]+):([^:'"\s]+/themes/[^:'"\s/]+)(?::[a-z,]+)?['"]?\s*$''')
DEFAULT_THEME = re.compile(r'^twenty[a-z]+$')
SKIP = re.compile(r'(?:^|/)(?:node_modules|vendor|tests?|fixtures|__tests__)/')


def compose_theme_mounts(files):
    """{repo-relative theme dir: container path} for every compose bind mount onto */themes/<name>."""
    mounts = {}
    for path, text in files.items():
        if not COMPOSE_FILE.search(path):
            continue
        base = posixpath.dirname(path)
        for source, target in COMPOSE_VOLUME.findall(text or ''):
            source = posixpath.normpath(posixpath.join(base, source))
            mounts[source.rstrip('/')] = target
    return mounts


def wordpress_theme_roots(files, paths=None):
    """Every theme directory in the repo, active theme(s) first. paths (optional) adds inventory-only paths."""
    every = sorted(set(files) | set(paths or ()))
    every = [p for p in every if not SKIP.search(p)]
    candidates = {}
    for path in every:
        name = PurePosixPath(path).name
        directory = posixpath.dirname(path)
        if name == 'style.css' and re.search(r'(?i)Theme Name\s*:', files.get(path) or ''):
            candidates.setdefault(directory, []).append({'kind': 'style-css', 'file': path})
        elif name == 'theme.json':
            candidates.setdefault(directory, []).append({'kind': 'theme-json', 'file': path})
    prefixes = {d: (d + '/' if d else '') for d in candidates}
    roots = []
    for directory, evidence in candidates.items():
        prefix = prefixes[directory]
        block_templates = [p for p in every if p.startswith(prefix + 'templates/') and p.endswith('.html')]
        php_templates = [p for p in every if posixpath.dirname(p) == directory and p.endswith('.php')
                         and PurePosixPath(p).stem in {'index', 'front-page', 'home', 'single', 'page', 'singular'}]
        if not block_templates and not php_templates:
            continue  # a theme.json design-token file or an empty mount point, not a theme
        kind = 'block' if block_templates and any(e['kind'] == 'theme-json' for e in evidence) or (
            block_templates and not php_templates) else 'classic'
        roots.append({'root': directory, 'kind': kind, 'active': False, 'evidence': list(evidence),
                      'template_count': len(block_templates) + len(php_templates)})
    mounts = compose_theme_mounts(files)
    for theme in roots:
        if theme['root'] in mounts:
            theme['active'] = True
            theme['evidence'].append({'kind': 'compose-bind-mount', 'target': mounts[theme['root']]})
    if not any(t['active'] for t in roots):
        own = [t for t in roots if not DEFAULT_THEME.match(PurePosixPath(t['root']).name or '')] or roots
        if len(own) == 1:
            own[0]['active'] = True
    roots.sort(key=lambda t: (not t['active'], t['root'].count('/'), t['root']))
    return roots
