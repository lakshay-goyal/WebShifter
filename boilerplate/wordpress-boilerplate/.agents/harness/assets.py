"""ecom-assets gate: asset brief, asset manifest and visible-provenance checks.

Record integrity only. It proves that every storefront image is declared with a role, that PDP truth
images are the client's own factual photos, that art-directed derivatives trace to a hashed factual
source, the approved brief and a passing image_agent QA result, and that provenance stays off the
page. It cannot see pixels: whether a render really preserved the product is the image_agent
fidelity gate (a recorded human/agent judgement), and baked-in text needs OCR or a recorded review.
"""
import hashlib
import importlib.util
import json
import re
from pathlib import Path

BRIEF = 'context/media/asset-brief.json'
DESIGN_RECORD = 'context/design/design-record.json'
MANIFEST = 'context/media/asset-manifest.json'
PDP_TRUTH = {'pdp_primary', 'pdp_gallery'}
FACTUAL_PREFIXES = ('context/data/products/', 'context/assets/brand/')
SOURCE_PREFIX = 'context/data/products/'
ART_DIRECTED_PREFIX = 'context/media/'

# Internal provenance wording that must never be rendered as visible page text. Narrow on purpose:
# a legally required customer disclosure is approved copy recorded in requirements, not this wording.
PROVENANCE = re.compile(
    r'generated\s+(?:room\s+)?(?:concept|scene|image|imagery|render|photo|inspiration)'
    r'|ai[\s-]*generated|room\s+concept|seating\s+inspiration|not\s+an?\s+exact\s+sku'
    r'|image\s+generated|illustrative\s+(?:only|scene|image)', re.I)

# Shot labels, spec annotations and other text an image tool bakes into pixels ("1 Hero", "(Estimated)").
LABELS = re.compile(
    r'\b\d+\s*[-_.]?\s*(?:hero|lifestyle|detail|front|back|side|angle|view|mockup|shot|scene)\b'
    r'|\b(?:hero|mockup|shot|scene|view)\s*[-_#]?\s*\d+\b|\bestimated\b|\bplaceholder\b|\bwatermark\b', re.I)

SCAN_DIRS = ('apps', 'packages', 'modules', 'wordpress/themes', 'context/design/previews')
SCAN_EXTS = {'.tsx', '.jsx', '.ts', '.js', '.mjs', '.html', '.htm', '.php', '.liquid', '.twig'}
SKIP_PARTS = {'node_modules', 'vendor', 'dist', 'build', '.git', 'tests', 'test', '__tests__', 'fixtures', '.turbo', '.cache'}
HIDDEN = [
    re.compile(r'<!--.*?-->', re.S),
    re.compile(r'/\*.*?\*/', re.S),
    re.compile(r'(?<![:\'"\w])//[^\n]*'),
    re.compile(r'\b(?:alt|aria-[a-z]+|data-[a-z0-9-]+)\s*=\s*(?:"[^"]*"|\'[^\']*\'|\{[^}]*\})', re.I),
    re.compile(r'\b(?:alt|altText|alt_text|provenance\w*)\s*:\s*(?:"[^"]*"|\'[^\']*\'|`[^`]*`)', re.I),
    re.compile(r'[\'"](?:alt|alt_text|provenance\w*)[\'"]\s*=>\s*(?:"[^"]*"|\'[^\']*\')', re.I),
]


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def baked_label_tokens(tokens):
    """Tokens (from OCR or a reviewer) that look like shot labels or spec annotations."""
    return [t for t in tokens or [] if LABELS.search(t)]


def visible_text(source):
    for pattern in HIDDEN:
        source = pattern.sub(lambda m: '\n' * m.group(0).count('\n'), source)
    return source


def scan_visible_provenance(root):
    """Heuristic scan of rendered source for internal provenance captions. Comments, alt/aria/data
    attributes and provenance metadata keys are ignored; anything left is visible page text."""
    root = Path(root).resolve()
    findings = []
    for base in SCAN_DIRS:
        folder = root / base
        if not folder.is_dir():
            continue
        for path in sorted(folder.rglob('*')):
            rel = path.relative_to(root)
            if path.suffix.lower() not in SCAN_EXTS or not path.is_file() or path.is_symlink():
                continue
            if SKIP_PARTS & set(rel.parts) or re.search(r'\.(test|spec)\.', path.name):
                continue
            try:
                text = visible_text(path.read_text(errors='ignore'))
            except OSError:
                continue
            for match in PROVENANCE.finditer(text):
                findings.append(f'{rel.as_posix()}:{text.count(chr(10), 0, match.start()) + 1}: "{match.group(0)}"')
    return findings


def _file(root, inside, ref, prefixes, what):
    relative = ref['path']
    target = inside(root, relative)
    if target.relative_to(root).as_posix() != relative:
        raise ValueError(what + ' path must be an exact repository-relative path: ' + relative)
    if prefixes and not relative.startswith(prefixes):
        raise ValueError(what + ' outside ' + ' or '.join(prefixes) + ': ' + relative)
    if not target.is_file():
        raise ValueError(what + ' missing: ' + relative)
    if sha(target) != ref['sha256']:
        raise ValueError(what + ' hash mismatch: ' + relative)
    return target


def _design_record():
    spec = importlib.util.spec_from_file_location('harness_assets_design_record', Path(__file__).with_name('design_record.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module


def _direction(root, inside, ref):
    """The approved direction: the design-record `design` section by canonical hash (what
    `stamp-design` prints as design_section_sha256), or a whole file (legacy client-design.json)."""
    what = 'approved direction (re-derive the brief after a direction change)'
    if 'section' not in ref:
        return _file(root, inside, ref, ('context/design/',), what)
    if ref['path'] != DESIGN_RECORD:
        raise ValueError(what + ': section is only valid with path ' + DESIGN_RECORD)
    target = inside(root, DESIGN_RECORD)
    if not target.is_file():
        raise ValueError(what + ' missing: ' + DESIGN_RECORD)
    value = json.loads(target.read_text()).get(ref['section'])
    if not isinstance(value, dict):
        raise ValueError(what + ': ' + DESIGN_RECORD + ' has no ' + ref['section'] + ' section')
    if _design_record().value_hash(value) != ref['sha256']:
        raise ValueError(what + ' hash mismatch: ' + DESIGN_RECORD + ' ' + ref['section'] + ' section')
    return target


def validate_brief(root, schema_errors, inside, read_json, project):
    root = Path(root).resolve()
    record = read_json(inside(root, BRIEF))
    errors = schema_errors(record, 'asset-brief')
    if errors:
        raise ValueError('; '.join(errors))
    if record['client_id'] != project['client_id']:
        raise ValueError('asset brief client identity mismatch')
    if record['platform'] != project.get('platform', record['platform']):
        raise ValueError('asset brief platform does not match project platform')
    _direction(root, inside, record['direction']['source'])
    ids = [p['id'] for p in record['products']]
    if len(ids) != len(set(ids)):
        raise ValueError('duplicate asset brief product ID')
    for product in record['products']:
        for image in product['factual_images']:
            _file(root, inside, image, (SOURCE_PREFIX,), 'factual source image for ' + product['id'])
        roles = [d['role'] for d in product['deliverables']]
        if len(roles) != len(set(roles)):
            raise ValueError('duplicate deliverable role for ' + product['id'] + '; use variations instead')
        for d in product['deliverables']:
            aw, ah = (float(x) for x in d['aspect'].split(':'))
            if aw <= 0 or ah <= 0 or d['width'] <= 0 or d['height'] <= 0:
                raise ValueError(f"deliverable {product['id']}/{d['role']} needs a positive aspect ratio and size")
            if abs(d['width'] / d['height'] - aw / ah) > 0.01 * (aw / ah):
                raise ValueError(f"deliverable {product['id']}/{d['role']} size does not match its aspect")
            for words in (d.get('alt', ''), d.get('notes', '')):
                if PROVENANCE.search(words):
                    raise ValueError(f"deliverable {product['id']}/{d['role']} puts provenance wording into page copy")
    return record


def validate_manifest(root, schema_errors, inside, read_json, project):
    root = Path(root).resolve()
    manifest = read_json(inside(root, MANIFEST))
    errors = schema_errors(manifest, 'asset-manifest')
    if errors:
        raise ValueError('; '.join(errors))
    if manifest['client_id'] != project['client_id']:
        raise ValueError('asset manifest client identity mismatch')
    assets = manifest['assets']
    for key in ('id', 'path'):
        values = [a[key] for a in assets]
        if len(values) != len(set(values)):
            raise ValueError('duplicate asset manifest ' + key)
    factual = {(a['path'], a['sha256']): a for a in assets if a['role'] == 'factual'}
    brief_sha = None
    if any(a['role'] == 'art_directed' for a in assets):
        if 'brief' not in manifest or manifest['brief']['path'] != BRIEF:
            raise ValueError('art-directed assets need the approved brief: brief.path must be ' + BRIEF)
        _file(root, inside, manifest['brief'], ('context/media/',), 'asset brief')
        brief_sha = manifest['brief']['sha256']

    for a in assets:
        label = a['id']
        _file(root, inside, a, None, 'asset ' + label)
        usage = set(a['usage'])
        qa = a['qa']
        if PROVENANCE.search(a.get('caption', '')):
            raise ValueError(label + ': visible caption carries internal provenance wording; keep it in alt context or admin metadata')
        if qa['baked_text']['result'] != 'none':
            raise ValueError(label + ': baked-in text detected; regenerate without text and set type in HTML/CSS')
        labels = baked_label_tokens(qa['baked_text'].get('tokens'))
        if labels:
            raise ValueError(label + ': baked-in shot/spec label in pixels: ' + ', '.join(labels))
        if a['role'] == 'factual':
            if 'generation' in a:
                raise ValueError(label + ': a factual image cannot carry a generation record')
            if not a['path'].startswith(FACTUAL_PREFIXES):
                raise ValueError(label + ': factual images must be client originals under ' + ' or '.join(FACTUAL_PREFIXES))
            if 'source' in a and (a['source']['path'], a['source']['sha256']) != (a['path'], a['sha256']):
                raise ValueError(label + ': a factual image is its own source')
            continue
        # art_directed
        if usage & PDP_TRUTH:
            raise ValueError(label + ': PDP primary/gallery images must be factual; use pdp_context for art-directed scenes')
        if not a['path'].startswith(ART_DIRECTED_PREFIX) or a['path'].startswith(SOURCE_PREFIX):
            raise ValueError(label + ': art-directed outputs belong under ' + ART_DIRECTED_PREFIX + ', never in product input folders')
        for key in ('source', 'generation', 'provenance'):
            if key not in a:
                raise ValueError(label + ': art-directed asset needs ' + key)
        _file(root, inside, a['source'], (SOURCE_PREFIX,), label + ' source product image')
        origin = factual.get((a['source']['path'], a['source']['sha256']))
        if not origin or origin['product_id'] != a['product_id']:
            raise ValueError(label + ': source must be a recorded factual image of the same product')
        if a['generation']['brief_sha256'] != brief_sha:
            raise ValueError(label + ': generated from a different or stale asset brief; regenerate or re-run collect')
        if qa.get('approved') is not True or qa.get('fidelity') != 'pass' or qa.get('creative') != 'pass' or qa.get('factual') not in {'pass', 'na'}:
            raise ValueError(label + ': image_agent QA must be approved with fidelity (geometry/colour/material) and creative gates passing')
        if 'record' in qa:
            _file(root, inside, qa['record'], ('context/media/',), label + ' QA record')
        provenance = a['provenance']
        if provenance['visible'] is not False:
            raise ValueError(label + ': provenance must be non-visible (admin metadata or alt context), never a visible caption')
        if provenance['record'] == 'admin_metadata' and not provenance.get('admin_field'):
            raise ValueError(label + ': admin_metadata provenance needs admin_field (the media meta key that stores it)')
        if a.get('caption'):
            raise ValueError(label + ': art-directed images carry no visible caption; provenance lives in metadata')

    art_products = {a['product_id'] for a in assets if a['role'] == 'art_directed'}
    with_truth = {a['product_id'] for a in assets if a['role'] == 'factual' and 'pdp_primary' in a['usage']}
    missing = sorted(art_products - with_truth)
    if missing:
        raise ValueError('products with art-directed imagery need a factual pdp_primary image: ' + ', '.join(missing))
    return manifest


def validate(root, schema_errors, inside, read_json, require=False):
    root = Path(root).resolve()
    project = read_json(root / 'context/project.json')
    findings = scan_visible_provenance(root)
    if findings:
        raise ValueError('visible provenance captions on the page (move them to alt text or admin metadata): ' + '; '.join(findings[:10]))
    result = {'outcome': 'passed', 'visible_provenance_findings': 0,
              'limitation': 'Record integrity and a heuristic source scan. Pixel fidelity and baked-in text rely on the recorded image_agent QA/OCR result.'}
    brief_present = (root / BRIEF).is_file()
    manifest_present = (root / MANIFEST).is_file()
    if require and not manifest_present:
        raise ValueError('asset manifest required: run ecom-assets (' + MANIFEST + ')')
    if brief_present:
        brief = validate_brief(root, schema_errors, inside, read_json, project)
        result['brief_products'] = len(brief['products'])
    if manifest_present:
        manifest = validate_manifest(root, schema_errors, inside, read_json, project)
        result['factual'] = sum(a['role'] == 'factual' for a in manifest['assets'])
        result['art_directed'] = sum(a['role'] == 'art_directed' for a in manifest['assets'])
    else:
        result['manifest'] = 'absent'
    return result
