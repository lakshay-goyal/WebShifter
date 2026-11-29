"""Read-only view of a client checkout for the site-level D checks: platform detection and source files.

    detect_platform(root)   'shopify-hydrogen' | 'wordpress' | None
    hydrogen_app_dir(root)  client-relative app dir holding routes.ts / root.tsx (e.g. 'apps/storefront/app')
    wordpress_layout(root)  {'config', 'seo', 'performance', 'theme'} client-relative paths that exist
    source_files(root, base, suffixes)  (relative path, text) pairs, skipping build output and dependencies
"""

from __future__ import annotations

import json
import os
from pathlib import Path

SKIP_DIRS = frozenset({'node_modules', 'dist', 'build', '.git', '.turbo', '.cache', 'vendor', 'context', '.react-router',
                       'coverage', 'uploads', 'wp'})
MAX_FILE_BYTES = 400_000


def _rel(root: Path, path: Path) -> str:
    return path.relative_to(root).as_posix()


def walk_files(start: Path):
    """Every file under `start`, pruning SKIP_DIRS (node_modules etc.) before descending."""
    for folder, dirs, files in os.walk(start):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith('.'))
        for name in sorted(files):
            yield Path(folder) / name


def hydrogen_app_dir(root):
    """The Hydrogen / React Router app dir (client-relative) whose package.json depends on @shopify/hydrogen."""
    root = Path(root)
    for routes in walk_files(root):
        if routes.name != 'routes.ts' or routes.parent.name != 'app':
            continue
        package = routes.parent.parent / 'package.json'
        try:
            data = json.loads(package.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            continue
        deps = {**(data.get('dependencies') or {}), **(data.get('devDependencies') or {})}
        if '@shopify/hydrogen' in deps:
            return _rel(root, routes.parent)
    return None


def wordpress_layout(root):
    root = Path(root)
    found = {}
    candidates = {'config': ['agency.config.json'], 'seo': ['modules/seo/seo.php'],
                  'performance': ['modules/performance/performance.php']}
    for key, options in candidates.items():
        for option in options:
            if (root / option).is_file():
                found[key] = option
                break
    themes = sorted(p for p in root.glob('wordpress/themes/*/theme.json'))
    if themes:
        found['theme'] = _rel(root, themes[0].parent)
    return found


def detect_platform(root):
    if hydrogen_app_dir(root):
        return 'shopify-hydrogen'
    layout = wordpress_layout(root)
    if 'config' in layout and ('seo' in layout or 'theme' in layout):
        return 'wordpress'
    return None


def read_text(root, rel):
    path = Path(root) / rel
    try:
        if path.stat().st_size > MAX_FILE_BYTES:
            return None
        return path.read_text(encoding='utf-8', errors='replace')
    except OSError:
        return None


def source_files(root, base='', suffixes=('.tsx', '.ts', '.jsx', '.js', '.css', '.php', '.json')):
    root = Path(root)
    start = root / base if base else root
    if not start.is_dir():
        return []
    out = []
    for path in walk_files(start):
        if path.suffix not in suffixes:
            continue
        if '.test.' in path.name or '.spec.' in path.name:
            continue
        text = read_text(root, _rel(root, path))
        if text is not None:
            out.append((_rel(root, path), text))
    return out
