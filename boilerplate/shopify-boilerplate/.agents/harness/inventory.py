#!/usr/bin/env python3
"""Deterministic, local-only first-party inventory; no model or network required."""
import argparse
import contextlib
import fcntl
import importlib.util
import tempfile
import hashlib
import json
import os
import re
from pathlib import Path

EXCLUDE = {'.git', 'node_modules', 'vendor', 'context', 'build', 'dist', '.turbo', '.shopify', '.expo', '__pycache__', 'coverage', 'uploads', 'artifacts', 'test-results', 'playwright-report'}
ROOTS = ('apps', 'packages', 'modules', 'bin', 'scripts', 'tests', 'config', 'infrastructure', 'public', 'assets', 'examples', 'docs', '.agents', '.github', 'wordpress/themes', 'wordpress/site/config')
# Fingerprints cover ALL nonprivate files in first-party roots; lexical extraction is intentionally narrower.
SUFFIXES = {'.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.php', '.css', '.html', '.md', '.toml', '.yaml', '.yml', '.py', '.sh', '.prisma', '.graphql', '.gql'}
ROOT_FILES = ('package.json', 'bun.lock', 'bun.lockb', 'agency.config.json', 'AGENTS.md', 'README.md', 'compose.yaml', 'compose.yml', 'compose.override.yaml', 'compose.override.yml', 'docker-compose.yaml', 'docker-compose.yml', 'Dockerfile', '.dockerignore', 'turbo.json', 'tsconfig.json', '.nvmrc', '.node-version', '.gitignore', '.gitattributes', 'wordpress/site/composer.json', 'wordpress/site/composer.lock', 'wordpress/site/wp-cli.yml')

def exclusion_reason(relative):
    path = Path(__file__).with_name('export_policy.py')
    spec = importlib.util.spec_from_file_location('harness_inventory_export_policy', path)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module.exclusion_reason(relative)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def read_json(path):
    return json.loads(path.read_text())

def source_files(root):
    root = Path(root).resolve()
    # Load once per scan, not once per file.
    spec = importlib.util.spec_from_file_location('harness_inventory_export_policy', Path(__file__).with_name('export_policy.py'))
    policy = importlib.util.module_from_spec(spec); spec.loader.exec_module(policy)
    found = set()
    for name in ROOTS:
        base = root / name
        if not base.is_dir() or any(p.is_symlink() for p in [base, *base.parents] if p != root and p.is_relative_to(root)):
            continue
        for current, dirs, files in os.walk(base, followlinks=False):
            dirs[:] = sorted(d for d in dirs if not (Path(current)/d).is_symlink() and not policy.exclusion_reason((Path(current)/d).relative_to(root).as_posix()))
            for name in files:
                p = Path(current) / name
                if not p.is_symlink() and not policy.exclusion_reason(p.relative_to(root).as_posix()): found.add(p)
    for name in ROOT_FILES:
        p = root / name
        if p.is_file() and not any(parent.is_symlink() for parent in [p, *p.parents] if parent != root and parent.is_relative_to(root)):
            found.add(p)
    return sorted(found)

def compact_symbols(text):
    exports = re.findall(r'export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|interface|type)\s+(\w+)', text)
    methods = re.findall(r'public\s+(?:static\s+)?function\s+(\w+)\s*\(([^)]*)\)', text)
    types = re.findall(r'(?:export\s+)?(?:interface|type)\s+(\w+Props)\s*(?:extends[^\{=]+)?[=\s]*\{([^}]+)\}', text, re.S)
    return {'exports': sorted(set(exports)), 'public_methods': [{'name': n, 'parameters': p.strip()} for n, p in methods], 'props_type_excerpts': [{'name': n, 'declaration': body.strip()[:5000]} for n, body in types]}

def build(root):
    root = Path(root).resolve()
    platform = 'wordpress' if (root / 'agency.config.json').exists() else 'shopify'
    files = source_files(root)
    hashes = {p.relative_to(root).as_posix(): digest(p.read_bytes()) for p in files}
    fingerprint = digest(json.dumps(hashes, sort_keys=True).encode())
    components, sections, features, services, packages, routes, tests = [], [], [], [], [], [], []
    graph = []
    for p in files:
        if p.suffix not in SUFFIXES: continue
        rel = p.relative_to(root).as_posix()
        text = p.read_text(errors='replace')
        base = {'id': rel, 'source': rel, 'sha256': hashes[rel], 'review_depth': 'static-extraction', 'verified': False}
        if p.name == 'package.json':
            obj = read_json(p)
            packages.append({**base, 'name': obj.get('name'), 'scripts': obj.get('scripts', {}), 'dependencies': obj.get('dependencies', {})})
        if p.name == 'component.json' and 'modules/components/components/' in rel:
            obj = read_json(p)
            components.append({**base, **{k: obj.get(k) for k in ('id', 'title', 'description', 'category', 'props', 'slots', 'customization')}, 'source': rel, 'renderer': str(p.with_name('render.php').relative_to(root)), 'usage': "agency_component('" + obj['id'] + "', $props)", 'admin_surface': 'agency-ui/' + obj['id']})
        elif (rel.startswith('packages/components/src/') or (rel.startswith('apps/') and '/components/' in rel and '/sections/' not in rel)) and p.suffix == '.tsx':
            sym = compact_symbols(text)
            components.append({**base, 'name': p.stem, 'category': p.parent.name, **sym, 'import_package': '@agency/components' if rel.startswith('packages/components/') else 'local application adapter', 'usage_note': 'Check exported symbol in packages/components/src/index.ts; prop excerpts are heuristic, inspect source for exact contract.'})
        if (rel.startswith('apps/storefront/app/components/sections/') and p.suffix == '.tsx') or (rel.startswith('wordpress/themes/agency-block-theme/sections/') and p.suffix == '.php'):
            sections.append({**base, 'name': p.stem, **compact_symbols(text)})
        if (rel.startswith('packages/commerce-core/src/') or rel.startswith('modules/commerce/lib/')) and p.suffix in {'.ts', '.php'} and '.test.' not in rel and p.name != 'index.ts':
            features.append({**base, 'name': p.stem, **compact_symbols(text)})
        if p.name == 'module.json' and '/_template/' not in rel:
            obj = read_json(p)
            services.append({**base, **{k: obj.get(k) for k in ('id', 'name', 'description', 'type', 'entry', 'requires', 'recommends', 'conflicts', 'requiresPlugins', 'settings', 'presets')}, 'source': rel, 'implementation': 'present-unreviewed', 'activation': 'unknown', 'verification': 'not_run'})
        if p.name == 'shopify.extension.toml':
            services.append({**base, 'name': p.parent.name, 'kind': 'shopify-extension', 'types': re.findall(r'^type\s*=\s*"([^"]+)"', text, re.M), 'targets': re.findall(r'^target\s*=\s*"([^"]+)"', text, re.M), 'api_versions': re.findall(r'^api_version\s*=\s*"([^"]+)"', text, re.M), 'implementation': 'scaffold-or-implementation-needs-review', 'activation': 'unknown', 'verification': 'not_run'})
        if '/routes/' in rel or ('register_rest_route' in text and p.suffix == '.php'):
            routes.append({**base, 'route_literals': re.findall(r'register_rest_route\(\s*[\'"]([^\'"]+)[\'"]\s*,\s*[\'"]([^\'"]+)', text)})
        if '/tests/' in rel or '.test.' in rel or '.spec.' in rel or 'smoke' in p.name:
            tests.append({**base, 'kind': 'test-source', 'execution': 'not_run'})
        imports = re.findall(r'(?:from\s+|require\(\s*)[\'"]([^\'"]+)', text) if p.suffix in {'.ts', '.tsx', '.js', '.mjs', '.jsx'} else []
        if imports:
            graph.append({'source': rel, 'imports': sorted(set(imports)), 'resolution': 'lexical-not-transitive'})
    if platform == 'shopify':
        for name, status in [('storefront', 'implemented-needs-client-verification'), ('admin', 'implemented-needs-installation'), ('mobile', 'scaffold-needs-device-verification'), ('agent-service', 'health-shell')]:
            if (root / 'apps' / name).exists():
                services.append({'id': 'app:' + name, 'name': name, 'source': 'apps/' + name, 'implementation': status, 'activation': 'unknown', 'verification': 'not_run'})
    section_types = []
    if platform == 'wordpress':
        registry = root / 'wordpress/themes/agency-block-theme/inc/storefront.php'
        if registry.exists():
            body = registry.read_text().split('function agency_storefront_sections()', 1)[-1].split('function agency_storefront_render', 1)[0]
            for ident, title in re.findall(r"'([^']+)'\s*=>\s*'([^']+)'", body):
                renderer = root / ('wordpress/themes/agency-block-theme/sections/' + ident + '.php')
                section_types.append({'id': ident, 'title': title, 'source': renderer.relative_to(root).as_posix() if renderer.exists() else registry.relative_to(root).as_posix(), 'admin_surface': 'agency-storefront/' + ident})
    else:
        registry = root / 'apps/storefront/app/components/sections/index.ts'
        if registry.exists():
            body = registry.read_text().split('export const SECTION_CATALOG', 1)[-1]
            for ident, component, description in re.findall(r'type:\s*"([^"]+)"\s*,\s*component:\s*"([^"]+)"\s*,\s*description:\s*"([^"]+)"', body):
                owner = next((entry['source'] for entry in sections if component in entry['exports']), registry.relative_to(root).as_posix())
                section_types.append({'id': ident, 'component': component, 'description': description, 'source': owner})
    meta = {'schema_version': 1, 'platform': platform, 'source_fingerprint': fingerprint, 'generation': 'deterministic-static-extraction', 'limitations': 'Presence is not activation. TS props/imports are lexical excerpts, not a type checker. Read the owning source before editing.'}
    return json.loads(json.dumps({
        'source-index.json': {**meta, 'files': hashes, 'excluded': sorted(EXCLUDE), 'roots': list(ROOTS)},
        'components.json': {**meta, 'count': len(components), 'components': components},
        'sections.json': {**meta, 'count': len(section_types), 'source_file_count': len(sections), 'section_types': section_types, 'sections': sections},
        'features.json': {**meta, 'count': len(features), 'features': features},
        'services.json': {**meta, 'count': len(services), 'services': services},
        'repo-map.json': {**meta, 'packages': packages, 'routes': routes},
        'test-map.json': {**meta, 'tests': tests},
        'dependency-map.json': {**meta, 'dependencies': graph},
        'index.json': {**meta, 'counts': {'source_files': len(files), 'components': len(components), 'section_source_files': len(sections), 'section_types': len(section_types), 'features': len(features), 'services': len(services), 'tests': len(tests)}, 'read_first': 'Use find <query> for a small packet; load individual records then owning source.', 'files': ['components.json', 'sections.json', 'features.json', 'services.json', 'repo-map.json', 'test-map.json', 'dependency-map.json', 'source-index.json']}
    }))

@contextlib.contextmanager
def inventory_lock(root):
    root = Path(root).resolve()
    for rel in ('context', 'context/state', 'context/knowledge', 'context/state/inventory.lock'):
        if (root/rel).is_symlink(): raise ValueError('inventory path cannot be a symlink: ' + rel)
    path = root/'context/state/inventory.lock'; path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('a+') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        try: yield
        finally: fcntl.flock(stream, fcntl.LOCK_UN)

def _stale(root, records):
    stale = []
    for name, record in records.items():
        path = Path(root)/'context/knowledge'/name
        try:
            if path.is_symlink() or read_json(path) != record: stale.append(name)
        except (OSError, ValueError): stale.append(name)
    return stale

def scan(root):
    root = Path(root).resolve()
    with inventory_lock(root):
        records = build(root)
        dest = root / 'context/knowledge'; dest.mkdir(parents=True, exist_ok=True)
        # Index is the final commit marker. Freshness checks compare every record and
        # reject any interrupted mixed generation rather than returning stale snippets.
        for name in [n for n in records if n != 'index.json'] + ['index.json']:
            if (dest/name).is_symlink(): raise ValueError('inventory file cannot be a symlink: ' + name)
            fd, temporary = tempfile.mkstemp(prefix='.' + name + '.', dir=dest)
            try:
                with os.fdopen(fd, 'w') as stream:
                    json.dump(records[name], stream, indent=2, sort_keys=True); stream.write('\n'); stream.flush(); os.fsync(stream.fileno())
                os.replace(temporary, dest/name)
            finally:
                if os.path.exists(temporary): os.unlink(temporary)
        return records['index.json']

def check(root):
    with inventory_lock(root):
        stale = _stale(root, build(root))
        return {'fresh': not stale, 'stale': stale}

def find(root, query, limit=10):
    with inventory_lock(root):
        records = build(root)
        stale = _stale(root, records)
        if stale: raise ValueError('inventory is stale; run cli.py scan before searching: ' + ', '.join(stale))
        query = query.strip().lower()
        if not query: raise ValueError('search query must be nonempty')
        matches = []
        for name, key in [('components.json', 'components'), ('sections.json', 'section_types'), ('sections.json', 'sections'), ('features.json', 'features'), ('services.json', 'services')]:
            for value in records[name][key]:
                labels = [str(value.get(k, '')).lower() for k in ('id', 'name', 'component', 'title')] + [str(x).lower() for x in value.get('exports', [])]
                text = json.dumps(value).lower()
                if query not in text: continue
                score = 100 if query in labels else 60 if any(label.startswith(query) for label in labels) else 30 if query in str(value.get('source', '')).lower() else 10
                matches.append((score, {'catalog': name, **value}))
        matches.sort(key=lambda item: (-item[0], item[1].get('source', ''), item[1].get('id', '')))
        return [record for _, record in matches[:max(1, min(limit, 50))]]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--check', action='store_true', help='fail if inventory differs; no catalog writes')
    parser.add_argument('--find', help='return ranked matching records only when inventory is fresh')
    parser.add_argument('--limit', type=int, default=10)
    args = parser.parse_args()
    try:
        if args.find: result = find(args.root, args.find, args.limit)
        elif args.check: result = check(args.root)
        else: result = scan(args.root)
        print(json.dumps(result, indent=2)); return int(args.check and not result['fresh'])
    except (ValueError, OSError) as exc:
        print(json.dumps({'outcome': 'failed', 'error': str(exc)})); return 1

if __name__ == '__main__': raise SystemExit(main())
