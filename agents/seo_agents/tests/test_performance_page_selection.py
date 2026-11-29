from seo_agents.codebase_exploration.site_model.site_model_assembly.lighthouse_and_link_checks import \
    select_performance_pages
from seo_agents.utils.config import setting_concurrency, setting_limit


def page(url, status='static', template=None, in_count=0, robots=None):
    return {'url': url, 'instance_status': status, 'template': template or url, 'links': {'in_count': in_count},
            'head': {'robots': {'value': robots}}, 'rendering': {'method': 'measured'}}


def site():
    pages = [page(u) for u in ('/', '/about', '/collections', '/search-help', '/contact')]
    pages.append(page('/products/:handle', 'template', '/products/:handle'))
    pages += [page(f'/products/p{i}', 'concrete', '/products/:handle', in_count=i) for i in range(236)]
    return pages


def test_static_pages_plus_three_busiest_products():
    chosen = select_performance_pages(site(), per_template=3, cap=None)
    urls = [p['url'] for p in chosen]
    assert urls[:5] == ['/', '/about', '/collections', '/contact', '/search-help']
    assert urls[5:] == ['/products/p235', '/products/p234', '/products/p233']


def test_noindex_pages_are_excluded():
    pages = site() + [page('/cart', robots='noindex, follow')]
    assert '/cart' not in [p['url'] for p in select_performance_pages(pages, 3, None)]


def test_max_pages_all_means_no_cap(monkeypatch):
    monkeypatch.setenv('SEO_LIGHTHOUSE_MAX_PAGES', 'all')
    assert setting_limit('SEO_LIGHTHOUSE_MAX_PAGES') is None
    assert len(select_performance_pages(site(), 236, setting_limit('SEO_LIGHTHOUSE_MAX_PAGES'))) == 241
    monkeypatch.setenv('SEO_LIGHTHOUSE_MAX_PAGES', '4')
    assert len(select_performance_pages(site(), 3, setting_limit('SEO_LIGHTHOUSE_MAX_PAGES'))) == 4


def test_concurrency_auto_is_between_one_and_four(monkeypatch):
    monkeypatch.setenv('SEO_LIGHTHOUSE_CONCURRENCY', 'auto')
    assert 1 <= setting_concurrency('SEO_LIGHTHOUSE_CONCURRENCY') <= 4
    monkeypatch.setenv('SEO_LIGHTHOUSE_CONCURRENCY', '2')
    assert setting_concurrency('SEO_LIGHTHOUSE_CONCURRENCY') == 2
