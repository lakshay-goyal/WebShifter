"""C4: on a CMS stack the structured-data check binds JSON-LD to the template (loader data), never literal values;
a static stack (Jekyll) keeps the literal graph. Synthetic page contexts over the fixture checkouts; no network."""

from pathlib import Path

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.change_proposals.change_record_v2 import change_record_v2
from seo_agents.seo_optimization.technical_seo_checks.structured_data_check import check_structured_data
from test_structured_data import block, make_ctx, prior_for, section

FIXTURES = Path(__file__).parent / 'fixtures'
HYDROGEN = FIXTURES / 'hydrogen_client'
JEKYLL = FIXTURES / 'sites' / 'jekyll'


def product_page(fingerprint, root):
    ctx = make_ctx('/products/widget', title='Widget — Acme', h1='Widget', site_type='ecommerce',
                   sections=[section('About the widget', block('p', 'A sturdy steel widget for workshops. Only $49.00.'))])
    ctx['fingerprint'] = fingerprint
    ctx['repo_root'] = str(root)
    return check_structured_data(ctx, prior_for(page_type='product', site_type='ecommerce', entities=['Widget']))


def v2(change):
    record = change_record_v2(change)
    assert record is not None, change
    assert validate_change({k: v for k, v in record.items() if k != 'check'}) == []
    return record


def test_hydrogen_product_gets_a_bound_component_and_no_literal_graph():
    res = product_page({'primary': 'shopify-hydrogen'}, HYDROGEN)
    changes = res['changes']
    assert changes and not any(c['op'] in ('insert_node', 'set_text') for c in changes)
    create = next(c for c in changes if c['op'] == 'create_file')
    body = create['code']['new_snippet']
    assert create['code']['file'] == 'apps/storefront/app/components/seo/ProductJsonLd.tsx'
    assert create['code']['file_sha256'] == '' and create['code']['old_snippet'] == ''
    for expression in ('product.title', 'selectedOrFirstAvailableVariant', 'availableForSale', 'featuredImage', 'vendor'):
        assert expression in body
    assert '49' not in body and 'Widget' not in body and 'application/ld+json' in body
    record = v2(create)
    assert (record['requirement'], record['applier'], record['op']) == ('hardcoded', 'code', 'create_file')


def test_hydrogen_product_route_edits_are_cut_from_the_real_route():
    res = product_page({'primary': 'shopify-hydrogen'}, HYDROGEN)
    inserts = {c['field']: c for c in res['changes'] if c['op'] == 'insert_snippet'}
    assert set(inserts) == {'head.json_ld.import', 'head.json_ld.loader_origin', 'head.json_ld.render'}
    route = (HYDROGEN / 'apps/storefront/app/routes/product.tsx').read_text()
    for change in inserts.values():
        code = change['code']
        assert code['file'] == 'apps/storefront/app/routes/product.tsx' and code['old_snippet'] in route
        assert code['new_snippet'].startswith(code['old_snippet']) or code['new_snippet'].endswith(code['old_snippet'])
        assert change['status'] == 'proposed'
        assert v2(change)['op'] == 'insert_snippet'
    assert '<ProductJsonLd product={product}' in inserts['head.json_ld.render']['code']['new_snippet']


def test_wordpress_relies_on_its_seo_module():
    res = product_page({'primary': 'wordpress-block-theme'}, FIXTURES / 'sites' / 'wp-block-woo')
    assert res['changes'] == []
    assert 'no literal graph' in res['data']['template_binding']


def test_jekyll_keeps_the_literal_graph():
    res = product_page({'primary': 'jekyll'}, JEKYLL)
    change = next(c for c in res['changes'] if c['field'] == 'head.json_ld')
    assert change['op'] in ('insert_node', 'set_text') and '@graph' in change['value']
    assert 'application/ld+json' in change['html']
    assert res['data']['template_binding'] is None
