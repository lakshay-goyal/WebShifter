#!/usr/bin/env python3
"""Export reviewed first-party Shopify source into a new isolated client directory."""
import argparse
import importlib.util
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def policy_module():
    spec = importlib.util.spec_from_file_location('harness_scaffold_export_policy', Path(__file__).with_name('export_policy.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module


def destination_path(out):
    requested = Path(out).absolute()
    # macOS system aliases are ordinary OS paths, not client-controlled aliases.
    system_aliases = {Path('/tmp'), Path('/var'), Path('/etc')} if sys.platform == 'darwin' else set()
    for path in [requested, *requested.parents]:
        if path.is_symlink() and path not in system_aliases:
            raise ValueError('Destination cannot traverse a symlink: ' + str(path))
    return requested.resolve()


def git_init_commit(path, client):
    try:
        subprocess.run(['git', 'init'], cwd=str(path), check=True, capture_output=True, text=True)
        subprocess.run(['git', 'add', '-A'], cwd=str(path), check=True, capture_output=True, text=True)
        subprocess.run(
            ['git', '-c', 'user.name=agency', '-c', 'user.email=agency@localhost',
             'commit', '-m', f'Initial client scaffold: {client}'],
            cwd=str(path), check=True, capture_output=True, text=True)
    except (OSError, subprocess.CalledProcessError) as exc:
        raise ValueError('Client exported but git init/commit failed: ' + str(exc))


def scaffold(source, out, client):
    source = Path(source).resolve(); out = destination_path(out)
    if out.exists(): raise ValueError('Destination exists; refusing to overwrite client work')
    if out.is_relative_to(source): raise ValueError('Destination must be outside the template')
    policy = policy_module(); plan = policy.export_plan(source, 'shopify')
    if plan['blocked']:
        raise ValueError('Export blocked by candidate credentials: ' + ', '.join(item['path'] for item in plan['blocked']))
    if '.agents/harness/cli.py' not in plan['files']: raise ValueError('Source is missing the client harness')
    out.parent.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(prefix='.client-scaffold-', dir=out.parent))
    try:
        for rel, expected in plan['files'].items():
            src = source/rel; dest = temp/rel
            if src.is_symlink() or any(p.is_symlink() for p in src.parents if p.is_relative_to(source)):
                raise ValueError('Source changed to a symlink during export: ' + rel)
            if hashlib.sha256(src.read_bytes()).hexdigest() != expected:
                raise ValueError('Source changed during export; create a new plan: ' + rel)
            dest.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(src, dest)
            if hashlib.sha256(dest.read_bytes()).hexdigest() != expected:
                raise ValueError('Source changed while copying: ' + rel)
        blocked = policy.check_tree(temp)
        if blocked: raise ValueError('Export validation failed: ' + ', '.join(item['path'] for item in blocked))
        cli = temp/'.agents/harness/cli.py'
        subprocess.run([sys.executable, str(cli), '--root', str(temp), 'init', '--client', client, '--platform', 'shopify'], check=True, capture_output=True, text=True)
        project = temp/'context/project.json'; obj = json.loads(project.read_text())
        commit = subprocess.run(['git', '-C', str(source), 'rev-parse', 'HEAD'], capture_output=True, text=True)
        dirty = subprocess.run(['git', '-C', str(source), 'status', '--porcelain'], capture_output=True, text=True)
        manifest = policy.public_manifest(plan)
        obj['template'] = {'commit': commit.stdout.strip() if commit.returncode == 0 else None, 'dirty': bool(dirty.stdout.strip()), 'export_manifest': 'context/template-export.json', 'export_sha256': manifest['manifest_sha256'], 'selection': 'Reviewed first-party workspace graph; activate only scoped services.'}
        project.write_text(json.dumps(obj, indent=2) + '\n')
        (temp/'context/template-export.json').write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')
        subprocess.run([sys.executable, str(cli), '--root', str(temp), 'scan'], check=True, capture_output=True, text=True)
        if out.exists() or out.is_symlink(): raise ValueError('Destination appeared during export; refusing to overwrite')
        temp.rename(out)
        git_init_commit(out, client)
    except BaseException:
        shutil.rmtree(temp, ignore_errors=True); raise
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--out', type=Path)
    parser.add_argument('--client')
    parser.add_argument('--plan', action='store_true', help='Print exact inclusion hashes/exclusions; no copy')
    args = parser.parse_args()
    try:
        if args.plan:
            plan = policy_module().export_plan(args.source, 'shopify'); print(json.dumps(plan, indent=2)); return int(bool(plan['blocked']))
        if not args.out or not args.client: parser.error('--out and --client are required unless --plan is used')
        print(scaffold(args.source, args.out, args.client)); return 0
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, str(exc) + '\n')

if __name__ == '__main__': raise SystemExit(main())
