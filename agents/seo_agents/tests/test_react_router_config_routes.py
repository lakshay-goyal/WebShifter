"""B4: React Router 7 config routes (app/routes.ts) parser and adapter."""

from pathlib import Path

from seo_agents.codebase_exploration.site_model.url_manifest import build_manifest, pattern_regex
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.framework_route_adapter_factory import adapter_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.react_router_config_routes import (
    _app_directory, parse_route_config, react_router_routes)

FIXTURES = Path(__file__).parent / 'fixtures' / 'route_configs'
HEEMAN = (FIXTURES / 'heeman_routes.ts').read_text()
NESTED = (FIXTURES / 'nested_routes.ts').read_text()


def test_heeman_routes_ts_gives_every_declared_route():
    rows = react_router_routes({'app/routes.ts': HEEMAN})
    pages = {r['url']: r for r in rows if r['kind'] == 'page'}
    assert set(pages) == {'/', '/products/:handle', '/collections', '/collections/:handle', '/cart',
                          '/email-automation/checkout', '/search', '/account', '/account/whatsapp-link',
                          '/design-system', '/sections', '/design-preview'}
    assert all(r['template'].startswith('app/routes/') for r in rows)
    assert pages['/']['template'] == 'app/routes/home.tsx'
    assert pages['/products/:handle']['is_dynamic'] and not pages['/cart']['is_dynamic']
    catch_all = [r for r in rows if r['kind'] == 'not-found']
    assert [(r['url'], r['template'], r['catch_all']) for r in catch_all] == [('/*', 'app/routes/catchall.tsx', True)]
    assert {u for u, r in pages.items() if r.get('internal_candidate')} == {'/design-system', '/sections', '/design-preview'}


def test_nested_config_layout_prefix_optional_and_flat_routes():
    entries = parse_route_config(NESTED)
    urls = {(e.kind, e.url, e.file) for e in entries}
    assert ('index', '/collections', 'routes/collections.tsx') in urls
    assert ('route', '/collections/:handle', 'routes/collection.tsx') in urls
    assert ('route', '/:lang?/journal', 'routes/journal.tsx') in urls
    assert [e.file for e in entries if e.kind == 'layout'] == ['layouts/shop.tsx']
    assert sum(e.kind == 'flat-routes' for e in entries) == 1
    assert not [e for e in entries if e.kind == 'gap']
    product = next(e for e in entries if e.url == '/products/:handle')
    assert product.layouts == ('layouts/shop.tsx',)


def test_flat_routes_call_delegates_and_unknown_entries_become_gaps():
    files = {'app/routes.ts': NESTED, 'app/routes/legacy.about.tsx': ''}
    rows = react_router_routes(files)
    assert any(r['adapter'] == 'remix-flat-routes' for r in rows)
    gap_src = 'export default [index("routes/home.tsx"), ...buildRoutes()] satisfies RouteConfig;'
    gaps = [r for r in react_router_routes({'app/routes.ts': gap_src}) if r['kind'] == 'gap']
    assert gaps and 'buildRoutes()' in gaps[0]['expression']


def test_app_directory_from_config_and_fallback_without_routes_ts():
    files = {'react-router.config.ts': 'export default { appDirectory: "src/app" }',
             'src/app/routes.ts': 'export default [index("routes/home.tsx")];'}
    assert _app_directory(files) == 'src/app'
    assert [r['template'] for r in react_router_routes(files)] == ['src/app/routes/home.tsx']
    flat = react_router_routes({'app/routes/_index.tsx': '', 'app/routes/blog.$slug.tsx': ''})
    assert {r['url'] for r in flat} == {'/', '/blog/:slug'}


def test_optional_segment_pattern_matches_with_and_without_it():
    regex = pattern_regex('/:lang?/journal')
    assert regex.match('/journal') and regex.match('/en/journal')
    assert not regex.match('/en/fr/journal')


def test_monorepo_hydrogen_manifest_uses_route_config():
    files = {'apps/storefront/app/routes.ts': HEEMAN, 'apps/storefront/package.json': '{}',
             **{f'apps/storefront/app/routes/{n}.tsx': '' for n in ('home', 'product', 'collection', 'catchall')}}
    fingerprint = {'primary': 'shopify-hydrogen', 'sites': [{'root': 'apps/storefront', 'primary': 'shopify-hydrogen'}]}
    rows, _ = adapter_routes(files, fingerprint)
    assert any(r['url'] == '/' and r['template'] == 'apps/storefront/app/routes/home.tsx' for r in rows)
    pages, notes = build_manifest({'files': files, 'inventory': []}, fingerprint)
    by_url = {p['url']: p for p in pages}
    assert by_url['/products/:handle']['is_dynamic'] and by_url['/collections/:handle']['is_dynamic']
    assert by_url['/']['template'] == 'apps/storefront/app/routes/home.tsx'
    assert not {'/home', '/product', '/catchall'} & set(by_url)
    assert any(r['file'] == 'apps/storefront/app/routes/catchall.tsx' for r in notes['soft_404_risk'])


def test_layout_rows_go_to_notes_and_pages_carry_layout_files():
    files = {'app/routes.ts': NESTED, 'app/layouts/shop.tsx': ''}
    pages, notes = build_manifest({'files': files, 'inventory': []}, {'primary': 'remix'})
    assert notes['layout_files'] == ['app/layouts/shop.tsx']
    product = next(p for p in pages if p['url'] == '/products/:handle')
    assert product['layout_files'] == ['app/layouts/shop.tsx']
