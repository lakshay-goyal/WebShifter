"""Structural checks for reference teardowns (schema v2 reference-observations.json).

The schema guarantees field presence and types. These checks enforce the parts a
schema cannot express: enough signature moves and carry-overs, internally linked
move IDs, and a do-not-copy list limited to assets (logo, artwork, photography,
copy or one brand's whole trade-dress combination) instead of design treatments.
Passing proves the teardown is structured and actionable, not that it is accurate;
review still judges it against the captured evidence.
"""
import re

SCHEMA_VERSION = 2

# Treatment vocabulary: what a reference teaches. Never a do-not-copy item on its own.
TREATMENT = re.compile(
    r'\b(?:colou?r(?:s|ing|[ -]?block(?:s|ing)?|[ -]?way)?|palettes?|hues?|tones?|'
    r'typograph\w*|type(?:face|setting)?s?|type[ -](?:scale|treatment|style)|fonts?|'
    r'lettering[ -]style|layouts?|grids?|composition|structure|spacing|whitespace|'
    r'density|rhythm|illustration[ -]style|illustrative[ -]style|art[ -](?:style|direction)|'
    r'photo(?:graphy)?[ -](?:style|treatment)|imagery(?:[ -](?:style|treatment))?|'
    r'shape[ -]language|shapes?|dividers?|waves?|curves?|motion|animations?|'
    r'interactions?|aesthetic|look(?: and feel)?|vibe|style|treatment)\b', re.I)
# Concrete, ownable things. A treatment word is allowed only next to one of these.
ASSET = re.compile(
    r'\b(?:logos?|logotypes?|wordmarks?|monograms?|mascots?|characters?|artworks?|'
    r'illustrations?|drawings?|photos?|photographs?|photography|product shots?|renders?|'
    r'labels?|packaging|bottles?|headlines?|taglines?|slogans?|copy|claims?|icons?|'
    r'stickers?|pattern (?:file|tile|artwork)|font files?)\b', re.I)
TRADE_DRESS_MIN = 3


def _norm(text):
    return ' '.join(re.findall(r'[a-z0-9]+', str(text).lower()))


def tied_to_asset(text):
    """True when the text names a concrete asset even after treatment words are removed."""
    return bool(ASSET.search(TREATMENT.sub(' ', text)))


def check_teardown(teardown, label):
    """Raise ValueError when a schema-valid teardown is not a usable teardown."""
    moves = teardown['signature_moves']
    ids = [m['id'] for m in moves]
    texts = {_norm(m['move']): m['id'] for m in moves}
    if len(set(ids)) != len(ids) or len(texts) != len(moves):
        raise ValueError(label + ': signature_moves need unique IDs and distinct moves')
    if len(moves) < 3:
        raise ValueError(label + ': teardown needs at least 3 signature_moves')
    known = set(ids)

    carried = [c['move_id'] for c in teardown['carry_over']]
    unknown = sorted(set(carried) - known)
    if unknown:
        raise ValueError(label + ': carry_over references unknown signature move: ' + ', '.join(unknown))
    if len(set(carried)) < 2:
        raise ValueError(label + ': teardown needs at least 2 carry_over entries for distinct signature moves')

    mapped = {m['move_id'] for m in teardown['component_mapping']}
    unknown = sorted(mapped - known)
    if unknown:
        raise ValueError(label + ': component_mapping references unknown signature move: ' + ', '.join(unknown))
    unmapped = sorted(set(carried) - mapped)
    if unmapped:
        raise ValueError(label + ': carried-over move lacks a component_mapping: ' + ', '.join(unmapped))

    blocked = set()
    trade_dress = 0
    for index, item in enumerate(teardown['do_not_copy']):
        where = label + ': do_not_copy/' + str(index)
        if item.get('move_id'):
            if item['move_id'] not in known:
                raise ValueError(where + ' references unknown signature move: ' + item['move_id'])
            blocked.add(item['move_id'])
        if _norm(item['asset']) in texts:
            blocked.add(texts[_norm(item['asset'])])
        if item['category'] == 'trade_dress_combination':
            trade_dress += 1
            if len(set(item.get('combination', []))) < TRADE_DRESS_MIN:
                raise ValueError(where + ': trade_dress_combination must name at least '
                    + str(TRADE_DRESS_MIN) + ' combined dimensions of one brand (for example palette + typography + layout)')
        elif item.get('combination'):
            raise ValueError(where + ': combination applies only to trade_dress_combination')
        elif TREATMENT.search(item['asset']) and not tied_to_asset(item['asset']):
            raise ValueError(where + ': treatment is not trade dress; adopt it in carry_over or tie it to a specific asset: '
                + item['asset'])
    if trade_dress > 1:
        raise ValueError(label + ': record one brand trade_dress_combination per teardown')
    if known <= blocked:
        raise ValueError(label + ': every signature move is in do_not_copy; carry the treatments over and block only assets')

    orders = [s['order'] for s in teardown['section_inventory']]
    if len(set(orders)) != len(orders):
        raise ValueError(label + ': section_inventory order values must be unique')
    if len({t['role'] for t in teardown['type_specimen']}) < 2:
        raise ValueError(label + ': type_specimen needs at least 2 distinct type roles')
    for spec in teardown['type_specimen']:
        if spec['weight'] > 1000:
            raise ValueError(label + ': type_specimen weight must be 100-1000')
    coverage = sum(c['coverage_pct'] for c in teardown['palette_clusters'])
    if any(c['coverage_pct'] > 100 for c in teardown['palette_clusters']) or coverage > 105:
        raise ValueError(label + ': palette_clusters coverage estimates exceed 100%')


def crawled_pages(research, manifest):
    """Screenshot path -> page record for every inspected storefront page needing a teardown."""
    if not research:
        return {}
    kinds = {item['id']: item['kind'] for item in manifest['references']}
    pages = {}
    for entry in research['references']:
        if entry['status'] != 'inspected' or kinds.get(entry['id']) != 'storefront':
            continue
        for page in entry['pages']:
            if page.get('screenshot'):
                pages[page['screenshot']['path']] = {**page, 'reference_id': entry['id']}
    return pages


def validate(manifest, required_pages):
    """Validate teardown quality and exact page coverage after image coverage passed."""
    for image in manifest['images']:
        check_teardown(image['teardown'], 'reference image ' + image['path'])
    declared = [p['evidence']['path'] for p in manifest['pages']]
    if len(set(declared)) != len(declared):
        raise ValueError('duplicate reference page teardown: ' + ', '.join(sorted({p for p in declared if declared.count(p) > 1})))
    if set(declared) != set(required_pages):
        missing = ', '.join(sorted(set(required_pages) - set(declared))) or 'none'
        extra = ', '.join(sorted(set(declared) - set(required_pages))) or 'none'
        raise ValueError('reference page teardown coverage mismatch (one per crawled storefront screenshot); missing: '
            + missing + '; extra/stale: ' + extra)
    for item in manifest['pages']:
        page = required_pages[item['evidence']['path']]
        label = 'reference page ' + item['evidence']['path']
        if item['evidence']['sha256'] != page['screenshot']['sha256']:
            raise ValueError(label + ': teardown evidence hash does not match the research screenshot')
        if (item['reference_id'], item['page_type'], item['viewport']) != (page['reference_id'], page['page_type'], page['viewport']):
            raise ValueError(label + ': teardown reference/page/viewport does not match the research record')
        check_teardown(item['teardown'], label)
    return manifest
