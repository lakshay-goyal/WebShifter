"""Keyword research never targets utility, internal or noindex routes (cart, account, search, design-preview ...)."""

import unittest

from seo_agents.exploration_report_reader.page_selection import keyword_target, select_page_ids, utility_or_internal
from seo_agents.keyword_research.page_brief_selector import PageBriefSelector


def page(pid, url, robots=None, **extra):
    head = {'robots': {'value': robots, 'method': 'source-literal' if robots else 'none'}}
    return {'id': pid, 'url': url, 'kind': 'page', 'instance_status': 'static', 'head': head, **extra}


# The heeman-shopify-caramel-arc (Hydrogen) audit gave every one of these but '/' and '/collections' keyword work.
PAGES = [
    page('home', '/'), page('collections', '/collections'), page('about', '/pages/about'),
    page('account', '/account'), page('cart', '/cart'), page('search', '/search'),
    page('whatsapp', '/account/whatsapp-link'), page('email-checkout', '/email-automation/checkout'),
    page('preview', '/design-preview', 'noindex, nofollow'), page('system', '/design-system', 'noindex, nofollow'),
    page('sections', '/sections', 'noindex, nofollow'), page('login', '/login'),
    page('hidden', '/landing/old-offer', 'noindex'), page('tool', '/internal-tool', internal_candidate=True),
    page('product-template', '/products/:handle', instance_status='template'),
]


class Reports:
    def __init__(self, pages):
        self.pages = {p['id']: p for p in pages}
        self.exploration, self.repo_context = {}, {}

    def page_rows(self):
        return [{'id': p['id'], 'url': p['url']} for p in self.pages.values()]


class StubLoader:
    def __init__(self, reports):
        self.reports = reports

    def load(self, _dir):
        return self.reports

    def site_origin(self, _reports, site_url):
        return site_url or 'https://shop.example'


class StubContextBuilder:
    def build(self, reports, pid, *, origin=None, site_url=None):
        return {'page_id': pid, 'url': reports.pages[pid]['url'], 'origin': origin, 'lang': 'en', 'title': pid,
                'description': None, 'headings': [], 'copy': [], 'images': [], 'links': []}


class KeywordTargetPages(unittest.TestCase):
    def test_utility_internal_and_noindex_routes_are_flagged(self):
        flagged = {p['url'] for p in PAGES if utility_or_internal(p)}
        self.assertEqual(flagged, {'/account', '/cart', '/search', '/account/whatsapp-link', '/email-automation/checkout',
                                   '/design-preview', '/design-system', '/sections', '/login', '/landing/old-offer',
                                   '/internal-tool'})
        self.assertFalse(keyword_target(PAGES[-1]))  # route templates stay excluded too

    def test_filter_runs_before_the_page_cap(self):
        reports = Reports(PAGES[3:] + PAGES[:3])  # utility pages first in page_rows() order
        self.assertEqual(select_page_ids(reports, set(), 3, keep=keyword_target), ['home', 'collections', 'about'])
        self.assertEqual(len(select_page_ids(reports, set(), 3)), 3)  # default (optimization) selection is unchanged
        self.assertIn('account', select_page_ids(reports, set(), 25))

    def test_page_brief_selector_skips_utility_pages(self):
        selector = PageBriefSelector(StubLoader(Reports(PAGES)), StubContextBuilder())
        _reports, _origin, briefs, packet = selector.select('unused', limit=25)
        self.assertEqual(sorted(briefs), ['about', 'collections', 'home'])
        self.assertEqual(sorted(p['url'] for p in packet['pages']), ['/', '/collections', '/pages/about'])


if __name__ == '__main__':
    unittest.main()
