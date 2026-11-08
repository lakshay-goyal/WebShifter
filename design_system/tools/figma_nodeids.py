"""Record native Figma node IDs from the importer ledger.

The Figma plugin cannot write files. After running figma/import-library.js in
Figma, copy the ledger shown by the plugin to figma/import-ledger.json and run:

    python3 tools/figma_nodeids.py --ledger figma/import-ledger.json

This updates each reference's metadata and figma/library.manifest.json, removes
the ID from pendingNative, refreshes the Button family mapping when present,
then rebuilds the catalogue and validates the vault.
"""
import argparse
import json
import subprocess
import sys

from vault import ROOT, read

COVERAGE = 'Recorded canonical reference states; application states remain adapter requirements'


def fail(message):
    print('FAIL: ' + message, file=sys.stderr)
    raise SystemExit(1)


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ledger', default='figma/import-ledger.json', help='Ledger JSON copied from the Figma plugin')
    parser.add_argument('--dry-run', action='store_true', help='Print planned changes without writing')
    parser.add_argument('--no-build', action='store_true', help='Do not run build.py and validate.py afterwards')
    args = parser.parse_args()

    ledger_path = ROOT / args.ledger
    if not ledger_path.is_file():
        fail('ledger not found: ' + args.ledger)

    ledger = read(args.ledger)
    if isinstance(ledger, dict) and isinstance(ledger.get('ledger'), dict):
        ledger = ledger['ledger']
    components = ledger.get('components') if isinstance(ledger, dict) else None
    if not isinstance(components, list) or not components:
        fail('ledger has no components[] array')

    manifest_path = ROOT / 'figma/library.manifest.json'
    manifest = read('figma/library.manifest.json')
    catalog = read('design-system.catalog.json')
    entries = catalog['entries']
    byid = {e['id']: e for e in entries}
    order = [e['id'] for e in entries]
    nodes = {n['id']: dict(n) for n in manifest['nodes']}
    pending = set(manifest.get('pendingNative', []))
    file_key = manifest['fileKey']

    changed = []
    for component in components:
        if not isinstance(component, dict):
            fail('invalid component record')
        ref_id = component.get('id')
        node_id = component.get('nodeId')
        if ref_id not in byid:
            fail('unknown reference in ledger: ' + str(ref_id))
        if not isinstance(node_id, str) or not node_id.strip():
            fail('missing nodeId for ' + ref_id)
        review_id = component.get('reviewId') or node_id
        page_id = component.get('pageId') or nodes.get(ref_id, {}).get('pageId') or '2:168'
        entry = byid[ref_id]

        existing = nodes.get(ref_id, {})
        if existing.get('nodeId') == node_id and entry.get('figma', {}).get('nodeId') == node_id:
            pending.discard(ref_id)
            continue

        metadata_path = ROOT / entry['metadata']
        metadata = json.loads(metadata_path.read_text())
        metadata['figma'] = {
            'fileKey': file_key,
            'nodeId': node_id,
            'referenceNodeId': node_id,
            'reviewNodeId': review_id,
            'pageId': page_id,
            'coverage': COVERAGE,
        }
        nodes[ref_id] = {
            'id': ref_id,
            'nodeId': node_id,
            'referenceNodeId': node_id,
            'reviewNodeId': review_id,
            'pageId': page_id,
            'kind': entry['kind'],
            'coverage': COVERAGE,
        }
        pending.discard(ref_id)
        changed.append(ref_id)
        if not args.dry_run:
            write_json(metadata_path, metadata)

    families = ledger.get('families') if isinstance(ledger, dict) else None
    if isinstance(families, list):
        for family in families:
            if isinstance(family, dict) and family.get('id') == 'button' and family.get('familyNodeId'):
                manifest['nativeButtonFamily'] = {
                    'id': 'button',
                    'familyNodeId': family['familyNodeId'],
                    'variantIds': family.get('variantIds', manifest.get('nativeButtonFamily', {}).get('variantIds', [])),
                }
                if not args.dry_run:
                    print('Updated Button family: ' + family['familyNodeId'])
                break

    manifest['nodes'] = [nodes[i] for i in order if i in nodes]
    manifest['pendingNative'] = [i for i in order if i in pending]
    if not args.dry_run:
        write_json(manifest_path, manifest)

    print(('Would update ' if args.dry_run else 'Updated ') + str(len(changed)) + ' native mappings; ' + str(len(pending)) + ' still pending.')
    if changed:
        print('Changed: ' + ', '.join(changed))
    if pending:
        print('Pending: ' + ', '.join(sorted(pending)))
    if not args.no_build and not args.dry_run:
        subprocess.run([sys.executable, str(ROOT / 'tools/build.py')], cwd=ROOT, check=True)
        subprocess.run([sys.executable, str(ROOT / 'tools/validate.py')], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
