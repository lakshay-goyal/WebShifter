import shutil
from pathlib import Path

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.technical_seo_checks.faceted_navigation_check import check, classify

CLIENT = Path(__file__).parent / 'fixtures' / 'hydrogen_client'
COLLECTION = 'apps/storefront/app/routes/collection.tsx'


def page(url, canonical=None, robots=None):
    return {'url': url.split('?')[0], 'raw_url': url, 'head': {'canonical': {'value': canonical},
                                                               'robots': {'value': robots}}}


def test_faceted_url_without_noindex_is_high():
    [finding] = check([page('/collections/x?sort_by=price-ascending', 'https://s/collections/x')])['findings']
    assert finding['severity'] == 'high' and 'noindex' in finding['message']


def test_correct_facet_and_cursor_pages_pass():
    pages = [page('/collections/x?filter.v.price.gte=10', 'https://s/collections/x', 'noindex, follow'),
             page('/collections/x?after=abc', 'https://s/collections/x?after=abc', 'noindex, follow')]
    assert check(pages)['findings'] == []


def test_cursor_canonical_to_page_one_is_flagged():
    found = check([page('/collections/x?after=abc', 'https://s/collections/x', 'noindex, follow')])['findings']
    assert [f['rule'] for f in found] == ['cursor_canonical_to_page_one']


def test_rel_prev_only_page_gives_no_finding():
    pg = page('/collections/x', 'https://s/collections/x')
    pg['head']['link_rel_prev'] = '/collections/x?after=a'
    assert check([pg])['findings'] == []


def test_client_source_gets_the_meta_change_once(tmp_path):
    root = tmp_path / 'c'
    shutil.copytree(CLIENT, root)
    out = check([], root)
    assert not [f for f in out['findings'] if f['rule'].startswith('pagination')]   # LoadMore is a real link
    imp, meta = out['changes']
    assert all(not validate_change(c) for c in out['changes'])
    assert 'collectionIndexing(origin' in meta['code']['new_snippet']
    text = (root / COLLECTION).read_text()
    for c in (imp, meta):
        text = text.replace(c['code']['old_snippet'], c['code']['new_snippet'])
    (root / COLLECTION).write_text(text)
    assert check([], root)['changes'] == []


def test_classify_woo_params():
    assert classify('/shop/?orderby=price') == 'facet' and classify('/shop/?filter_color=red') == 'facet'
    assert classify('/collections/x') == 'plain'
