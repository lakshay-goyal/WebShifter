import shutil
from pathlib import Path

import pytest

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.technical_seo_checks.wordpress_plumbing_check import check_wordpress_plumbing

CLIENT = Path(__file__).parent / 'fixtures' / 'wordpress_client'


@pytest.fixture
def client(tmp_path):
    root = tmp_path / 'wp'
    shutil.copytree(CLIENT, root)
    return root


def apply(root, changes):
    for c in changes:
        path = root / c['code']['file']
        text = path.read_text()
        assert text.count(c['code']['old_snippet']) == 1, c['evidence']['rule']
        path.write_text(text.replace(c['code']['old_snippet'], c['code']['new_snippet']))


def test_unpatched_yields_five_and_patched_zero(client):
    out = check_wordpress_plumbing(client)
    rules = sorted(c['evidence']['rule'] for c in out['changes'])
    assert rules == ['wp_brand_fallback_flag', 'wp_facet_noindex', 'wp_paged_canonical', 'wp_seo_filters', 'wp_seo_methods']
    assert all(not validate_change(c) for c in out['changes'])
    assert 'single canonical (core rel_canonical removed)' in out['passing']
    apply(client, out['changes'])
    seo = (client / 'modules/seo/seo.php').read_text()
    assert "strtok($url, '?')" in seo and '$this->hasFacetQuery()' in seo and 'wp_sitemaps_add_provider' in seo
    assert check_wordpress_plumbing(client)['changes'] == []


def test_product_without_brand_points_at_migration_and_filter(client):
    page = {'url': '/product/hook/', 'structured_data': [{'@type': 'Product', 'offers': {'availability': 'InStock'}}]}
    [finding] = [f for f in check_wordpress_plumbing(client, [page])['findings'] if f['rule'] == 'wp_product_brand']
    assert any('Brands' in fix for fix in finding['fix']) and any('productBrandFallback' in fix for fix in finding['fix'])


def test_theme_visibility_helper(client):
    theme = client / 'wordpress/themes/t'
    (theme / 'inc').mkdir(parents=True)
    (theme / 'sections').mkdir()
    (theme / 'theme.json').write_text('{}')
    (theme / 'inc/storefront.php').write_text('<?php\n// store\n')
    for name in ('product-details.php', 'product-gallery.php'):
        (theme / 'sections' / name).write_text("<?php\nif (!$product || !$product->is_visible()) { return; }\n")
    out = check_wordpress_plumbing(client)
    vis = [c for c in out['changes'] if c['evidence']['rule'] == 'wp_product_visibility']
    assert len(vis) == 3 and 'agency_product_page_visible' in vis[0]['code']['new_snippet']
