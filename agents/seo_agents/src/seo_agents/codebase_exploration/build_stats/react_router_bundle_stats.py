"""Per-route gzip JS of a React Router 7 / Hydrogen client build (spec D2), from `dist/client/assets/manifest-*.js`.

The manifest assigns `window.__reactRouterManifest = {entry: {module, imports, css}, routes: {id: {module, imports,
parentId, path}}}`. A route's first-load JS is entry.module + entry.imports + root (module + imports) + the route's
module + imports, each file counted once, gzip-compressed (level 9) the way a CDN serves it.

    route_bundle_stats(app_root, budget_bytes=174080, noindex_route_ids=())  {'routes': [...], 'budget_bytes', 'manifest'}
    write_bundle_stats(out_dir, stats)  <out>/performance/bundles.json

Reading only: `bun run build` is NOT run here (it writes into the client); pass build=True to opt in.
"""

from __future__ import annotations

import gzip
import json
import re
import subprocess
from pathlib import Path

DEFAULT_SCRIPT_BUDGET = 174_080
NOINDEX_ROUTE_HINTS = ('design-system', 'design-preview', 'sections', 'cart', 'account', 'email-checkout', 'search',
                       'whatsapp-link', 'catchall')


def parse_manifest(text):
    match = re.search(r'=\s*(\{.*\})\s*;?\s*$', text.strip(), re.S)
    return json.loads(match.group(1)) if match else {}


def find_manifest(app_root):
    found = sorted(Path(app_root).glob('dist/client/assets/manifest-*.js'), key=lambda p: p.stat().st_mtime)
    return found[-1] if found else None


def _gzip_size(path, cache):
    if path not in cache:
        try:
            cache[path] = len(gzip.compress(path.read_bytes(), compresslevel=9))
        except OSError:
            cache[path] = None
    return cache[path]


def route_bundle_stats(app_root, budget_bytes=DEFAULT_SCRIPT_BUDGET, noindex_route_ids=None, *, build=False):
    app_root = Path(app_root)
    if build:
        subprocess.run(['bun', 'run', 'build'], cwd=app_root, check=False, capture_output=True, timeout=600)
    manifest_path = find_manifest(app_root)
    if not manifest_path:
        return {'status': 'not-built', 'reason': f'no dist/client/assets/manifest-*.js under {app_root} (run the '
                'client build to measure route JS)', 'routes': [], 'budget_bytes': budget_bytes}
    manifest = parse_manifest(manifest_path.read_text(encoding='utf-8', errors='replace'))
    client_dir = app_root / 'dist' / 'client'
    entry = manifest.get('entry') or {}
    routes = manifest.get('routes') or {}
    root = routes.get('root') or {}
    shared = [entry.get('module'), *(entry.get('imports') or []), root.get('module'), *(root.get('imports') or [])]
    cache, rows = {}, []
    noindex = set(noindex_route_ids) if noindex_route_ids is not None else None
    for route_id, route in sorted(routes.items()):
        if route_id == 'root':
            continue
        files = list(dict.fromkeys(f for f in [*shared, route.get('module'), *(route.get('imports') or [])] if f))
        sizes = {f: _gzip_size(client_dir / f.lstrip('/'), cache) for f in files}
        total = sum(v for v in sizes.values() if v)
        report_only = (route_id in noindex) if noindex is not None else any(h in route_id for h in NOINDEX_ROUTE_HINTS)
        rows.append({'id': route_id, 'path': route.get('path'), 'module': route.get('module'), 'gzip_bytes': total,
                     'files': len(files), 'missing_files': [f for f, v in sizes.items() if v is None],
                     'status': 'fail' if total > budget_bytes else 'pass', 'report_only': report_only})
    return {'status': 'measured', 'manifest': str(manifest_path), 'budget_bytes': budget_bytes, 'routes': rows}


def write_bundle_stats(out_dir, stats):
    target = Path(out_dir) / 'performance' / 'bundles.json'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(stats, indent=2) + '\n', encoding='utf-8')
    return target
