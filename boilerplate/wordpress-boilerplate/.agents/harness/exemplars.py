#!/usr/bin/env python3
"""Locate the agency's twelve quality-bar exemplar images (ART-DIRECTION.md section 2).

A client repository holds them at ``.agents/harness/exemplars/`` (create-client.sh copies
them there). In the agency monorepo they stay in place at ``boilerplate/``, the parent of
each boilerplate root. packages/verify/lib/common.mjs ``findExemplars()`` applies the same
rule. The images are private third-party study material: open them to study the moves,
never publish them or copy them into a storefront (public/, theme assets/ or signature/).

    python3 .agents/harness/exemplars.py            # JSON: directory, source and file paths
    python3 .agents/harness/exemplars.py --check    # also verify every file's sha256
"""
import argparse
import hashlib
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANIFEST = HERE / 'exemplars.json'
CLIENT_DIR = '.agents/harness/exemplars'


def manifest():
    return json.loads(MANIFEST.read_text())['exemplars']


def _has_any(directory, entries):
    return directory.is_dir() and any((directory / e['file']).is_file() for e in entries)


def exemplars_dir(root=None, override=None):
    """Return (directory, source) for the exemplars, or (None, None) when absent.

    Order: an explicit override, then ``<root>/.agents/harness/exemplars/`` (client repo),
    then ``<root>/..`` (monorepo: boilerplate/ beside each boilerplate root).
    """
    root = Path(root or HERE.parents[1]).resolve()
    entries = manifest()
    if override is not None:
        path = Path(override).expanduser().resolve()
        return (path, 'override') if _has_any(path, entries) else (None, None)
    for path, source in ((root / CLIENT_DIR, 'client'), (root.parent, 'monorepo')):
        if _has_any(path, entries): return path, source
    return None, None


def exemplar_files(root=None, override=None, check=False):
    directory, source = exemplars_dir(root, override)
    files, missing, changed = [], [], []
    for entry in manifest():
        path = directory / entry['file'] if directory else None
        if path is None or not path.is_file():
            missing.append(entry['file']); continue
        item = {'id': entry['id'], 'brand': entry['brand'], 'path': str(path)}
        if check:
            item['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
            if item['sha256'] != entry['sha256']: changed.append(entry['file'])
        files.append(item)
    return {'dir': str(directory) if directory else None, 'source': source, 'files': files,
            'missing': missing, 'changed': changed,
            'use': 'Open each path with your image-viewing tool; annotations are in .agents/harness/ART-DIRECTION.md section 2. Private study material: never copy into the storefront.'}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--root', type=Path)
    parser.add_argument('--dir', type=Path, help='Explicit exemplar directory (overrides the lookup)')
    parser.add_argument('--check', action='store_true', help='Fail when any exemplar is missing or changed')
    args = parser.parse_args(argv)
    result = exemplar_files(args.root, args.dir, check=args.check)
    print(json.dumps(result, indent=2))
    return int(args.check and bool(result['missing'] or result['changed']))


if __name__ == '__main__': raise SystemExit(main())
