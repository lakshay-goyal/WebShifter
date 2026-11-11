#!/usr/bin/env python3
"""Local, dependency-free WordPress wiki maintenance. No credentials or store writes."""
from __future__ import annotations
import argparse, datetime, hashlib, json, re, sys
import urllib.parse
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

def capture(args):
    import subprocess
    command=[sys.executable,str(VAULT/'tools/capture-sources.py')]
    if args.ids: command += ['--only', *args.ids.split(',')]
    return subprocess.call(command)


def lint(args):
    errors, warnings = [], []
    pages = notes()
    paths = {p.relative_to(VAULT).with_suffix('').as_posix(): p for p in pages}
    stems = {}
    for k, p in paths.items(): stems.setdefault(p.stem, []).append(k)
    links = {k: set() for k in paths}
    catalog = {x['id']: x for x in read_json(CATALOG, [])}
    manifest = read_json(MANIFEST, [])
    ids=[x['id'] for x in read_json(CATALOG, [])]
    if len(ids)!=len(set(ids)): errors.append('duplicate source catalog IDs')
    for k, p in paths.items():
        s = p.read_text()
        # Exclude code fences when parsing example wikilinks and frontmatter.
        body = re.sub(r'```.*?```', '', s, flags=re.S)
        if not s.startswith('---\n'): errors.append(f'{k}: missing frontmatter')
        for field in ['title','type','updated','status','summary','sources','repo_paths','tags']:
            if fm_value(s, field) is None: errors.append(f'{k}: missing {field}')
        for field in ['sources','repo_paths','tags']:
            value=fm_value(s,field,[])
            if not isinstance(value,list) or any(not isinstance(x,str) for x in value):
                errors.append(f'{k}: {field} must be a string array')
        try: datetime.date.fromisoformat(str(fm_value(s,'updated','')))
        except ValueError: errors.append(f'{k}: invalid updated date')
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
    index_text=(VAULT/'index.md').read_text() if (VAULT/'index.md').exists() else ''
    indexed={x.split('|')[0].split('#')[0] for x in re.findall(r'\[\[([^\]]+)\]\]',index_text)}
    for path in paths:
        if path != 'index' and path not in indexed: errors.append('not cataloged in index: '+path)
    for record in manifest:
        if record.get('review_depth') not in {'captured-only','outline-reviewed','section-reviewed'}:
            errors.append('invalid source review depth: '+record['id'])
        if record.get('status') == 'captured':
            raw=read_json(VAULT/record['path'],{})
            if raw.get('sha256') != record.get('upstream_sha256'): errors.append('upstream digest mismatch: '+record['id'])
    # Wiki integrity checks do not establish live URL validity or platform behavior.
    canvas = VAULT / 'WordPress Service Map.canvas'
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
    # Inspect source roots, including new untracked modules, without traversing core/vendor/runtime data.
    roots=['apps','bin','config','docs','modules','infrastructure','packages','tests','wordpress/themes','wordpress/site/config','.agents','.github']
    candidates=set()
    excluded={'node_modules','vendor','.git','__pycache__','artifacts','build','dist'}
    import os
    for root in roots:
        base=REPO/root
        if not base.exists(): continue
        for current, dirs, files in os.walk(base):
            dirs[:]=sorted(d for d in dirs if d not in excluded)
            for name in files:
                if name.startswith('.env') and not name.endswith('.example'): continue
                if name.endswith(('.log','.sql','.gz','.zip','.pyc')): continue
                candidates.add(Path(current)/name)
    for name in ['AGENTS.md','README.md','package.json','bun.lock','agency.config.json','compose.yaml','wordpress/site/composer.json','wordpress/site/composer.lock','.gitignore']:
        if (REPO/name).is_file(): candidates.add(REPO/name)
    packages=[]
    for p in sorted(candidates):
        if p.name=='package.json':
            d=json.loads(p.read_text())
            packages.append({'path':str(p.relative_to(REPO)),'name':d.get('name'),'dependencies':d.get('dependencies',{}),'devDependencies':d.get('devDependencies',{}),'scripts':d.get('scripts',{}),'engines':d.get('engines',{})})
    return {'packages':packages,'source_file_sha256':{p.relative_to(REPO).as_posix():digest(p.read_bytes()) for p in sorted(candidates) if p.is_file()}}


def audit(args):
    current = inventory()
    if args.snapshot:
        data_hash=digest((json.dumps(current,sort_keys=True)+'\n').encode())[:12]
        dest = VAULT / 'raw/repository' / (datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H-%M-%SZ')+'-'+data_hash+'.json')
        dest.parent.mkdir(parents=True, exist_ok=True)
        data = json.dumps(current,indent=2) + '\n'
        if dest.exists() and dest.read_text() != data: raise ValueError('Repository snapshot exists; preserve it and use a new dated snapshot')
        if not dest.exists():
            with dest.open('x') as f: f.write(data)
        print(dest.relative_to(VAULT)); return 0
    snapshots = sorted((VAULT/'raw/repository').glob('*.json'))
    if not snapshots: print('No repository baseline'); return 1
    previous = read_json(snapshots[-1], {})
    if previous['packages'] != current['packages']: print('DRIFT: workspace dependencies/scripts changed')
    old, new = previous['source_file_sha256'], current['source_file_sha256']
    changed = [p for p in sorted(old.keys() | new.keys()) if old.get(p) != new.get(p)]
    for p in changed: print('DRIFT:',p)
    if not changed and previous['packages'] == current['packages']: print('Repository matches captured baseline')
    return bool(changed or previous['packages'] != current['packages'])

def main():
    parser=argparse.ArgumentParser(description=__doc__); sub=parser.add_subparsers(dest='command',required=True)
    p=sub.add_parser('capture'); p.add_argument('--ids'); p.set_defaults(run=capture)
    p=sub.add_parser('lint'); p.add_argument('--strict',action='store_true'); p.set_defaults(run=lint)
    p=sub.add_parser('search'); p.add_argument('query'); p.add_argument('--limit',type=int,default=12); p.set_defaults(run=search)
    p=sub.add_parser('repo-audit'); p.add_argument('--snapshot',action='store_true'); p.set_defaults(run=audit)
    args=parser.parse_args(); sys.exit(args.run(args))
if __name__ == '__main__': main()
