from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.technical_seo_checks.product_lifecycle_check import check

GONE = '/products/brass-hook-classic'


def page(url, status=200, **extra):
    return {'url': url, 'http': {'status': status}, **extra}


def previous_with_breadcrumb():
    crumbs = {'@type': 'BreadcrumbList', 'itemListElement': [
        {'item': 'https://s/'}, {'item': 'https://s/collections/brass-hardware'}, {'item': 'https://s' + GONE}]}
    return [page(GONE, structured_data=[crumbs])]


def test_disappeared_product_redirects_to_previous_collection():
    out = check([page(GONE, 404)], previous_with_breadcrumb(), previous_run_at='2026-11-20', today='2026-11-29')
    [entry] = out['entries']
    assert entry['target'] == '/collections/brass-hardware' and entry['status'] == 301
    assert entry['evidence'][:2] == ['404 on 2026-11-29', 'in previous run 2026-11-20']
    assert all(not validate_change(c) for c in out['changes'])
    assert out['changes'][0]['applier'] == 'admin_migration'


def test_no_collection_known_gives_needs_input_never_home():
    out = check([page(GONE, 404)], [page(GONE)])
    [entry] = out['entries']
    assert entry['status'] == 'needs_input' and entry['target'] is None
    assert out['changes'][0]['status'] == 'needs_input'


def test_out_of_stock_page_gets_no_redirect_and_no_noindex():
    oos = page('/products/x', structured_data=[{'@type': 'Product', 'offers': {'availability': 'https://schema.org/OutOfStock'}}])
    out = check([oos], [oos])
    assert out['entries'] == [] and out['findings'] == []
    oos['head'] = {'robots': {'value': 'noindex'}}
    assert [f['rule'] for f in check([oos])['findings']] == ['out_of_stock_noindexed']


def test_owner_csv_wins(tmp_path):
    owner = tmp_path / 'discontinued.csv'
    owner.write_text('handle,replaced_by\nbrass-hook-classic,brass-hook-v2\n')
    [entry] = check([page(GONE, 404)], previous_with_breadcrumb(), owner_csv=owner)['entries']
    assert entry['target'] == '/products/brass-hook-v2' and entry['resolved_by'] == 'owner replaced_by'


def test_404_without_any_signal_is_ignored():
    assert check([page(GONE, 404)])['entries'] == []
