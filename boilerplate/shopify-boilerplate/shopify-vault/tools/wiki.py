#!/usr/bin/env python3
"""Local, dependency-free Shopify wiki maintenance. No credentials or store writes."""
from __future__ import annotations
import argparse, concurrent.futures, datetime, hashlib, json, re, sys, time
import urllib.parse, urllib.request
from pathlib import Path

VAULT = Path(__file__).resolve().parents[1]
REPO = VAULT.parent
CATALOG = VAULT / 'source-catalog.json'
MANIFEST = VAULT / 'raw/source-manifest.json'
SKIP = {'raw', '.obsidian', 'tools'}

def read_json(path, default):
    return json.loads(path.read_text()) if path.exists() else default

def notes():
    return sorted(p for p in VAULT.rglob('*.md') if not set(p.relative_to(VAULT).parts) & SKIP)

def fm_value(text, key, default=None):
    m = re.search(r'^' + re.escape(key) + r': (.+)$', text, re.M)
    if not m: return default
    try: return json.loads(m.group(1))
    except json.JSONDecodeError: return m.group(1)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def capture_one(entry, stamp, existing):
    source_id, url = entry['id'], entry['url']
    if urllib.parse.urlparse(url).netloc != 'shopify.dev':
        raise ValueError('Only curated shopify.dev sources can be captured')
    if any(x['id'] == source_id and x['captured_on'] == stamp and x['url'] == url and x['status'] == 'captured' for x in existing):
        return None
    fetch_url = url.split('#')[0].rstrip('/')
    if not fetch_url.endswith('.md'): fetch_url += '.md'
    error = ''
    for attempt in range(3):
        try:
            req = urllib.request.Request(fetch_url, headers={'User-Agent': 'ShopifyAgencyWiki/1.0 (local documentation archive)'})
            with urllib.request.urlopen(req, timeout=30) as response:
                if urllib.parse.urlparse(response.url).netloc != 'shopify.dev':
                    raise ValueError('Redirect left official Shopify documentation')
                body, resolved = response.read(), response.url
            text = body.decode('utf-8')
            if '<!doctype html' in text[:500].lower() or len(body) < 100:
                raise ValueError('Expected official Markdown document')
            h = digest(body)
            path = Path('raw/shopify') / stamp / (source_id + '-' + h[:12] + '.md')
            target = VAULT / path
            target.parent.mkdir(parents=True, exist_ok=True)
            # Immutable source artifacts: never replace an existing snapshot.
            if target.exists():
                if target.read_bytes() != body: raise ValueError('Immutable path collision')
            else:
                with target.open('xb') as f: f.write(body)
            return {'id': source_id, 'url': url, 'resolved_url': resolved,
                    'captured_on': stamp, 'path': path.as_posix(), 'sha256': h,
                    'bytes': len(body), 'status': 'captured', 'review_depth': 'captured-only'}
        except Exception as exc:
            error = str(exc)
            if attempt < 2: time.sleep(attempt + 1)
    return {'id': source_id, 'url': url, 'captured_on': stamp, 'status': 'failed', 'error': error}

def capture(args):
    stamp = args.date or datetime.date.today().isoformat()
    datetime.date.fromisoformat(stamp)
    if args.workers < 1 or args.workers > 6: raise ValueError('Use 1–6 workers')
    catalog = read_json(CATALOG, [])
    if args.ids:
        wanted = set(args.ids.split(','))
        unknown = wanted - {x['id'] for x in catalog}
        if unknown: raise ValueError('Unknown IDs: ' + ', '.join(sorted(unknown)))
        catalog = [x for x in catalog if x['id'] in wanted]
    manifest = read_json(MANIFEST, [])
    # Network concurrency only; this never starts agent workers.
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(capture_one, e, stamp, manifest) for e in catalog]
        for future in concurrent.futures.as_completed(futures):
            record = future.result()
            if record:
                manifest.append(record)
                # Persist completed work even if another source fails.
                MANIFEST.parent.mkdir(parents=True, exist_ok=True)
                MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n')
                print(record['id'], record['status'], record.get('error', record.get('bytes')), flush=True)
    active = {x['id']: x for x in manifest if x['captured_on'] == stamp}
    failed = [x for x in active.values() if x['status'] == 'failed']
    return bool(failed)

def lint(args):
    errors, warnings = [], []
    pages = notes()
    paths = {p.relative_to(VAULT).with_suffix('').as_posix(): p for p in pages}
    stems = {}
    for k, p in paths.items(): stems.setdefault(p.stem, []).append(k)
    links = {k: set() for k in paths}
    catalog = {x['id']: x for x in read_json(CATALOG, [])}
    manifest = read_json(MANIFEST, [])
    for k, p in paths.items():
        s = p.read_text()
        # Exclude code fences when parsing example wikilinks and frontmatter.
        body = re.sub(r'```.*?```', '', s, flags=re.S)
        if not s.startswith('---\n'): errors.append(f'{k}: missing frontmatter')
        for field in ['title','type','updated','status','summary','sources','repo_paths','tags']:
            if fm_value(s, field) is None: errors.append(f'{k}: missing {field}')
        for ref in fm_value(s, 'sources', []):
            if ref not in catalog: errors.append(f'{k}: unknown source {ref}')
        for ref in fm_value(s, 'repo_paths', []):
            if not (REPO / ref).exists(): errors.append(f'{k}: missing repo path {ref}')
        for raw in re.findall(r'\[\[([^\]]+)\]\]', body):
            target = raw.split('|')[0].split('#')[0].removesuffix('.md')
            if not target: continue
            if target in paths: resolved = target
            elif len(stems.get(target, [])) == 1: resolved = stems[target][0]
            else:
                errors.append(f'{k}: unresolved/ambiguous link [[{target}]]'); continue
            if resolved != k: links[k].add(resolved)
        for target in re.findall(r'(?<!!)\[[^\]]+\]\(([^)\n]+)\)', body):
            target = target.strip('<>')
            if urllib.parse.urlparse(target).scheme or target.startswith('#'):
                continue
            local = urllib.parse.unquote(target.split('#')[0].split('?')[0])
            if local and not (p.parent / local).exists():
                errors.append(f'{k}: missing Markdown link {target}')
        if fm_value(s, 'type') == 'topic' and not fm_value(s, 'sources', []):
            errors.append(f'{k}: topic has no official source')
    inbound = {k: 0 for k in paths}
    for targets in links.values():
        for target in targets: inbound[target] += 1
    for k, count in inbound.items():
        if not count and k not in {'AGENTS', 'index', 'README'}: warnings.append(f'orphan: {k}')
    # index is a catalog; test reachability from Home separately.
    roots = [k for k in paths if k == '00-Start/Home']
    seen, todo = set(), roots[:]
    while todo:
        k = todo.pop()
        if k not in seen: seen.add(k); todo.extend(links[k] - seen)
    for k in paths.keys() - seen:
        if k not in {'AGENTS','README','index'}: warnings.append(f'not reachable from Home: {k}')
    for record in manifest:
        if record['status'] != 'captured': continue
        path = VAULT / record['path']
        if not path.exists() or digest(path.read_bytes()) != record['sha256']:
            errors.append(f'raw source missing or modified: {record["id"]}')
    for source_id in catalog:
        if not any(x['id'] == source_id and x['url'] == catalog[source_id]['url'] and x['status'] == 'captured' for x in manifest):
            errors.append(f'uncaptured source: {source_id}')
    canvas = VAULT / 'Shopify Service Map.canvas'
    if canvas.exists():
        data = read_json(canvas, {})
        node_ids = {n['id'] for n in data.get('nodes', [])}
        for node in data.get('nodes', []):
            if node.get('type') == 'file' and not (VAULT / node['file']).is_file():
                errors.append(f'canvas: missing file {node["file"]}')
        for edge in data.get('edges', []):
            if edge['fromNode'] not in node_ids or edge['toNode'] not in node_ids:
                errors.append(f'canvas: dangling edge {edge["id"]}')
    for prefix, items in [('ERROR',errors),('WARN',warnings)]:
        for item in items: print(prefix + ': ' + item)
    print(f'{len(pages)} notes; {sum(map(len,links.values()))} links; {len(catalog)} source IDs; {len(errors)} errors; {len(warnings)} warnings')
    return bool(errors or (args.strict and warnings))

def search(args):
    words = args.query.lower().split()
    hits = []
    for p in notes():
        s = p.read_text(); low = s.lower()
        if all(w in low for w in words):
            title = fm_value(s, 'title', p.stem)
            score = sum(low.count(w) + 10 * str(title).lower().count(w) for w in words)
            hits.append((score, str(p.relative_to(VAULT)), fm_value(s,'summary','')))
    for score, path, summary in sorted(hits, reverse=True)[:args.limit]: print(f'{path}\n  {summary}')
    return 0

def inventory():
    packages = []
    import os
    package_files = []
    for root, dirs, files in os.walk(REPO):
        dirs[:] = sorted(d for d in dirs if d not in {'node_modules','.git','.shopify','build','dist','.expo','.turbo','shopify-vault'})
        if 'package.json' in files: package_files.append(Path(root) / 'package.json')
    for p in sorted(package_files):
        d = json.loads(p.read_text())
        packages.append({'path':str(p.relative_to(REPO)), 'name':d.get('name'),
                         'dependencies':d.get('dependencies',{}), 'devDependencies':d.get('devDependencies',{}),
                         'scripts':d.get('scripts',{}), 'engines':d.get('engines',{})})
    tracked = __import__('subprocess').check_output(['git','ls-files','-z'],cwd=REPO).decode().split('\0')
    selected = [p for p in tracked if p and not p.startswith('shopify-vault/') and not p.endswith(('.png','.ico','.lock','.tsbuildinfo'))
                and not (Path(p).name.startswith('.env') and not p.endswith('.env.example'))]
    files = {p:digest((REPO/p).read_bytes()) for p in selected if (REPO/p).is_file()}
    return {'packages':packages, 'tracked_file_sha256':files}

def audit(args):
    current = inventory()
    if args.snapshot:
        dest = VAULT / 'raw/repository' / (datetime.date.today().isoformat() + '.json')
        dest.parent.mkdir(parents=True, exist_ok=True)
        data = json.dumps(current,indent=2) + '\n'
        if dest.exists() and dest.read_text() != data: raise ValueError('Repository snapshot exists; preserve it and use a new dated snapshot')
        if not dest.exists(): dest.write_text(data)
        print(dest.relative_to(VAULT)); return 0
    snapshots = sorted((VAULT/'raw/repository').glob('*.json'))
    if not snapshots: print('No repository baseline'); return 1
    previous = read_json(snapshots[-1], {})
    if previous['packages'] != current['packages']: print('DRIFT: workspace dependencies/scripts changed')
    old, new = previous['tracked_file_sha256'], current['tracked_file_sha256']
    changed = [p for p in sorted(old.keys() | new.keys()) if old.get(p) != new.get(p)]
    for p in changed: print('DRIFT:',p)
    if not changed and previous['packages'] == current['packages']: print('Repository matches captured baseline')
    return bool(changed or previous['packages'] != current['packages'])

def main():
    parser=argparse.ArgumentParser(description=__doc__); sub=parser.add_subparsers(dest='command',required=True)
    p=sub.add_parser('capture'); p.add_argument('--date'); p.add_argument('--ids'); p.add_argument('--workers',type=int,default=4); p.set_defaults(run=capture)
    p=sub.add_parser('lint'); p.add_argument('--strict',action='store_true'); p.set_defaults(run=lint)
    p=sub.add_parser('search'); p.add_argument('query'); p.add_argument('--limit',type=int,default=12); p.set_defaults(run=search)
    p=sub.add_parser('repo-audit'); p.add_argument('--snapshot',action='store_true'); p.set_defaults(run=audit)
    args=parser.parse_args(); sys.exit(args.run(args))
if __name__ == '__main__': main()
