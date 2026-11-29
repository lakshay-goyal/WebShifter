import json
import shutil
from collections import Counter
from pathlib import Path

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.internal_linking.internal_link_graph_planner import (
    AnchorBook, InternalLinkGraphPlanner, build_graph, simulate)

CLIENT = Path(__file__).parent / 'fixtures' / 'hydrogen_client'


def page(url, out=(), robots=None, title=None):
    return {'url': url, 'instance_status': 'concrete', 'head': {'robots': {'value': robots}, 'title': {'value': title}},
            'links': {'out': [{'href': h, 'kind': 'internal'} for h in out]}, 'http': {'status': 200}}


def fixture_site():
    """home, 3 collections, 12 products: 7 listed by a collection, 5 orphans; plus /cart and a noindex page."""
    products = [f'/products/p{i:02d}' for i in range(12)]
    collections = ['/collections/a', '/collections/b', '/collections/c']
    listed = {'/collections/a': products[0:3], '/collections/b': products[3:5], '/collections/c': products[5:7]}
    pages = [page('/', collections + ['/cart']), page('/cart', robots='noindex'),
             page('/hidden', robots='noindex, follow')]
    pages += [page(c, listed[c], title=c.rsplit('/', 1)[-1].upper() + ' · shop') for c in collections]
    pages += [page(p) for p in products]
    return pages


def test_related_products_template_brings_orphans_to_zero():
    plan = InternalLinkGraphPlanner(max_new_per_page=5).plan(fixture_site())
    assert plan['orphans_before'] == 5 and plan['orphans_after'] == 0
    assert plan['depth_hist_after']['4+'] == 0
    assert {p['strategy'] for p in plan['placements']} >= {'related_products', 'product_breadcrumbs'}


def test_constraints():
    pages = fixture_site()
    plan = InternalLinkGraphPlanner(max_new_per_page=5).plan(pages)
    edges = [e for p in plan['placements'] for e in p['edges']] + [e for c in plan['content'] for e in c['edges']]
    assert not any(t in {'/cart', '/hidden'} for _, t in edges)
    assert not any(s == t for s, t in edges)
    per_page = Counter(s for p in plan['placements'] for s, _ in p['edges'])
    assert max(per_page.values()) <= 5


def test_anchor_reuse_at_most_twice_and_never_shared():
    book = AnchorBook({'/collections/a': {'primary_keyword': 'brass hooks'},
                       '/collections/b': {'primary_keyword': 'brass hooks', 'secondary_keywords': ['iron hooks']}})
    assert book.take('/collections/a', {}) == 'brass hooks'
    assert book.take('/collections/a', {}) == 'brass hooks'
    assert book.take('/collections/a', {}) != 'brass hooks'
    assert book.take('/collections/b', {}) == 'iron hooks'


def test_deep_collection_goes_to_menu_migration(tmp_path):
    pages = fixture_site()
    pages[0]['links']['out'] = [{'href': '/collections/a', 'kind': 'internal'}]
    planner = InternalLinkGraphPlanner(max_new_per_page=5)
    plan = planner.plan(pages)
    menu = [c for c in plan['content'] if c['kind'] == 'menu_item']
    assert menu and all(c['target'].startswith('/collections/') for c in menu)
    paths = planner.write(tmp_path, plan)
    entries = json.loads(paths['migration'].read_text())['entries']
    assert entries and json.loads(paths['plan'].read_text())['links']
    assert paths['script'].name == 'shopify-menus.mjs'


def test_simulate_counts_depth_and_orphans():
    graph = build_graph([page('/', ['/a']), page('/a', ['/b']), page('/b'), page('/c')])
    orphans, depths, hist = simulate(graph)
    assert orphans == ['/c'] and depths['/b'] == 2 and hist['4+'] == 1


def test_hydrogen_template_locations_and_change(tmp_path):
    root = tmp_path / 'client'
    shutil.copytree(CLIENT, root)
    plan = InternalLinkGraphPlanner(root, max_new_per_page=5).plan(fixture_site())
    where = {p['strategy']: (p['file'], p['line']) for p in plan['placements']}
    assert where['related_products'][0] == 'apps/storefront/app/routes/product.tsx' and where['related_products'][1]
    assert where['product_breadcrumbs'][1]
    query, loader = plan['changes']
    assert 'productRecommendations(productHandle: $handle, intent: RELATED)' in query['code']['new_snippet']
    assert loader['depends_on'] == [query['id']]
    assert all(not validate_change(c) for c in plan['changes'])
