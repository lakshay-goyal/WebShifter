"""Synthetic ecom-research fixtures. Never real company research, crawl output or human waivers."""
import hashlib
import json

MANIFEST = 'context/design/reference-research/crawl-manifest.json'
WIDTHS = {'mobile': (390, 844), 'desktop': (1440, 900)}
RETRIEVED = '2026-01-01T12:00:00Z'


def _write(root, relative, data):
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data if isinstance(data, bytes) else data.encode())
    return {'path': relative, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}


def crawl_site(root, site_id, url, source='reference', types=('home', 'collection', 'product'), outcome='captured'):
    """Write synthetic per-page artifacts at both widths and return the crawl-manifest site record."""
    pages = []
    for page_type in types:
        for viewport, (width, height) in WIDTHS.items():
            stem = f'context/design/reference-research/{site_id}/crawl/{page_type}-{width}'
            page_url = url.rstrip('/') + '/' + ('' if page_type == 'home' else page_type)
            pages.append({'page_type': page_type, 'viewport': viewport, 'width': width, 'height': height,
                'url': page_url, 'final_url': page_url, 'http_status': 200, 'retrieved_at': RETRIEVED,
                'html': _write(root, stem + '.html', '<html>Synthetic capture, not a real crawl</html>'),
                'screenshot': _write(root, stem + '.png', b'synthetic-png-not-a-real-capture'),
                'computed': _write(root, stem + '.computed.json', json.dumps({'synthetic': True})),
                'image_sources': [], 'stylesheet_urls': []})
    site = {'id': site_id, 'url': url, 'source': source, 'outcome': outcome,
        'robots': {'url': url.rstrip('/') + '/robots.txt', 'http_status': 200},
        'attempts': [{'mode': 'headless', 'started_at': RETRIEVED, 'outcome': outcome, 'http_status': 0, 'note': 'synthetic'}],
        'discovered_page_types': sorted(types), 'pages': pages if outcome != 'blocked' else []}
    if outcome != 'captured':
        site['blocker'] = 'Synthetic HTTP 403'
    return site


def write_manifest(root, sites):
    """Merge sites (by id) into the crawl manifest."""
    path = root / MANIFEST
    existing = json.loads(path.read_text())['sites'] if path.is_file() else []
    merged = {site['id']: site for site in existing}
    merged.update({site['id']: site for site in sites})
    _write(root, MANIFEST, json.dumps({'schema_version': 1, 'generated_at': RETRIEVED, 'tool': 'synthetic-fixture',
        'sites': [merged[key] for key in sorted(merged)]}, indent=2))


def competitor(index, tier, source='research', url=None, name=None):
    cid = f'{tier}-{index}'
    return {'id': cid, 'name': name or f'Rival{tier.title()}{index}', 'url': url or f'https://{tier}{index}.example.com/',
        'tier': tier, 'source': source, 'positioning': 'Synthetic positioning',
        'price_band': {'label': 'mid', 'basis': 'Synthetic fixture, no real prices'},
        'page_types_captured': ['collection', 'home', 'product'],
        'signature_moves': ['Synthetic move one', 'Synthetic move two'],
        'ux_patterns_to_adopt': ['Synthetic pattern'], 'gaps_to_exploit': ['Synthetic gap'],
        'evidence': [{'url': url or f'https://{tier}{index}.example.com/', 'accessed_at': '2026-01-01'}]}


def seed_research(root, extra=()):
    """Complete, schema-valid research outputs; idempotent unless competitors.json is absent."""
    if (root / 'context/research/competitors.json').exists():
        return
    entries = [competitor(i, 'direct') for i in range(1, 6)] + [competitor(i, 'aspirational') for i in range(1, 4)] + list(extra)
    write_manifest(root, [crawl_site(root, c['id'], c['url'], 'competitor', tuple(c['page_types_captured'])) for c in entries])
    _write(root, 'context/research/competitors.json', json.dumps({'schema_version': 1, 'researched_at': '2026-01-01',
        'search_queries': ['synthetic query one', 'synthetic query two', 'synthetic query three'], 'competitors': entries}, indent=2))
    names = ' and '.join(c['name'] for c in entries[:2])
    _write(root, 'context/research/company.md', '\n'.join([
        '# Synthetic company research (fixture, not real findings)', '## Website', '- https://shop.example.com/ accessed 2026-01-01',
        '## Socials', '- https://social.example.com/shop accessed 2026-01-01', '## Marketplaces', '- https://market.example.com/shop accessed 2026-01-01',
        '## Reviews and press', '- None found; searched synthetic queries on 2026-01-01', '']))
    _write(root, 'context/research/category-conventions.md', '\n'.join(
        f'## {heading}\nSynthetic convention seen at {names}.\n' for heading in ['Home', 'Collection', 'Product (PDP)', 'Cart']))
    _write(root, 'context/research/brand-sprint.md', '\n'.join([
        'Status: proposed', f'Derived from {names}.', '## Display face', 'Synthetic display serif.',
        '## Palette', '#112233 #445566 #778899', '## Motif', 'Synthetic motif.', '## Imagery', 'Synthetic imagery style.', '']))
