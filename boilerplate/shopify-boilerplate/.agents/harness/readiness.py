"""Validate the generated three-input build plan; this does not certify its truth."""
import hashlib
from pathlib import Path


CAPABILITIES = {'catalog', 'payments', 'delivery', 'tax', 'policies', 'access', 'integrations'}


def _design_record():
    import importlib.util
    spec = importlib.util.spec_from_file_location('harness_design_record', Path(__file__).with_name('design_record.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module


def validate(root, schema_errors, inside, read_json, launch=False):
    root = Path(root).resolve()
    # design-record.json `readiness` wins; legacy build-readiness.json is read for one version.
    record = _design_record().section(root, 'readiness', read_json)
    errors = schema_errors(record, 'build-readiness')
    if errors:
        raise ValueError('; '.join(errors))
    project = read_json(root/'context/project.json')
    if record['client_id'] != project['client_id']:
        raise ValueError('readiness client identity mismatch')
    implementation = record['implementation']
    if (project['platform'] == 'shopify') != (implementation == 'hydrogen_typescript'):
        raise ValueError('readiness implementation does not match project platform')

    def source(item, prefix):
        relative = item['path']
        target = inside(root, relative)
        if not relative.startswith(prefix) or target.relative_to(root).as_posix() != relative:
            raise ValueError('readiness source outside allowed input folder: '+relative)
        if not target.is_file():
            raise ValueError('readiness source missing: '+relative)
        if hashlib.sha256(target.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError('readiness source hash mismatch: '+relative)

    sources = record['inputs']['business'] + [record['inputs']['guidelines']]
    paths = [item['path'] for item in sources]
    if len(paths) != len(set(paths)):
        raise ValueError('readiness business and guidelines sources must be distinct')
    if record['inputs']['guidelines']['path'] != 'context/intake/guidelines.md':
        raise ValueError('readiness guidelines must be context/intake/guidelines.md')
    for item in sources:
        source(item, 'context/intake/')

    for name in ['assets', 'capabilities', 'assumptions']:
        ids = [item['id'] for item in record[name]]
        if len(ids) != len(set(ids)):
            raise ValueError('duplicate readiness '+name+' ID')
    if not CAPABILITIES <= {item['id'] for item in record['capabilities']}:
        raise ValueError('readiness must account for catalog, payments, delivery, tax, policies, access and integrations')

    blockers = []
    for item in record['assets']:
        if item['status'] == 'ready':
            if item['rights'] != 'approved' or not item.get('approval', '').strip():
                raise ValueError('ready asset needs approved rights and an approval record: '+item['id'])
            if not isinstance(item.get('source'), dict):
                raise ValueError('ready asset needs an exact local source and hash: '+item['id'])
            source(item['source'], ('context/assets/brand/', 'context/data/products/'))
        if item['blocks_launch'] and item['status'] != 'ready':
            blockers.append('asset '+item['id'])
    for item in record['capabilities']:
        if item['blocks_launch'] and item['status'] == 'missing':
            blockers.append('capability '+item['id'])
    for item in record['assumptions']:
        if item['blocks_launch'] and item['status'] != 'confirmed':
            blockers.append('assumption '+item['id'])
    if launch and record['target'] != 'production':
        raise ValueError('prototype readiness cannot pass verify/release; promote the plan after resolving launch inputs')
    if launch and blockers:
        raise ValueError('launch inputs unresolved: '+', '.join(blockers))
    return {'outcome': 'passed', 'target': record['target'], 'launch_blockers': blockers,
            'limitation': 'Record integrity only. Review scope completeness, approvals and actual provider/browser evidence separately.'}
