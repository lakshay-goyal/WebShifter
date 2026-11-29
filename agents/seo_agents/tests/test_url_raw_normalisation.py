"""B10: inspect_url keeps the raw URL and its hygiene flags; normalize_path is unchanged."""

import unittest

from seo_agents.codebase_exploration.site_model.issue_ranking import _url_hygiene_issues
from seo_agents.codebase_exploration.site_model.url_manifest import _ManifestPages, href_flags, inspect_url, normalize_path


class InspectUrlTests(unittest.TestCase):
    def test_flags_and_key(self):
        info = inspect_url('/Shop//Item_1/?Color=red')
        self.assertEqual(info['normalized_url'], '/Shop/Item_1')
        self.assertEqual(info['raw_url'], '/Shop//Item_1/?Color=red')
        for flag in ('uppercase', 'underscore', 'double_slash', 'query_params', 'trailing_slash'):
            self.assertIn(flag, info['flags'])
        self.assertEqual(info['query'], ['Color'])

    def test_more_flags(self):
        self.assertIn('index_file', inspect_url('/blog/index.html')['flags'])
        self.assertIn('html_suffix', inspect_url('/about.html')['flags'])
        self.assertIn('deep', inspect_url('/a/b/c/d/e')['flags'])
        self.assertIn('too_long', inspect_url('/' + 'a' * 120)['flags'])
        self.assertIn('non_ascii', inspect_url('/café')['flags'])
        self.assertEqual(inspect_url('/about')['flags'], [])

    def test_normalize_path_unchanged(self):
        cases = {'/about/': '/about', '/blog/index.html': '/blog', '/a.html': '/a', '//x//y/': '/y', 'about': '/about',
                 '/shop?orderby=price': '/shop', '/': '/', 'https://example.com/x/': '/x'}
        for raw, expected in cases.items():
            self.assertEqual(normalize_path(raw), expected, raw)
        self.assertIsNone(normalize_path('mailto:a@b.c'))
        self.assertIsNone(normalize_path('https://other.com/x', 'https://example.com'))
        self.assertIsNone(inspect_url(None))

    def test_href_flags(self):
        self.assertEqual(href_flags('/Products/X?ref=nav'), ['query_params', 'uppercase'])
        self.assertEqual(href_flags(None), [])
        self.assertEqual(href_flags('#top'), [])
        self.assertEqual(href_flags('https://Other.com/A'), [])
        self.assertEqual(href_flags('https://shop.com/A', own_hosts=('shop.com',)), ['uppercase'])


class ManifestRawUrlTests(unittest.TestCase):
    def test_case_variants_merge_into_one_page(self):
        pages = _ManifestPages(None, ())
        first = pages.add('/About', None, 'sitemap')
        second = pages.add('/about/', None, 'crawl')
        self.assertIs(first, second)
        self.assertEqual(first['raw_url'], '/About')
        self.assertEqual([r['url'] for r in first['raw_urls']], ['/About', '/about/'])
        self.assertEqual(first['raw_urls'][1]['discovered'], 'crawl')
        self.assertIn('case_variants', first['url_flags'])
        self.assertIn('trailing_slash', first['url_flags'])

    def test_raw_urls_capped(self):
        pages = _ManifestPages(None, ())
        for i in range(15):
            page = pages.add('/x?i=%d' % i, None, 'crawl')
        self.assertEqual(len(page['raw_urls']), 10)
        self.assertEqual(page['url_flags'], ['query_params'])

    def test_dynamic_patterns_get_no_flags(self):
        page = _ManifestPages(None, ()).add('/products/:handle', 't.tsx', 'adapter', is_dynamic=True, status='template')
        self.assertNotIn('url_flags', page)


class UrlHygieneIssueTests(unittest.TestCase):
    def test_fixture_link_produces_uppercase_and_query_issues(self):
        pages = [{'id': 'p1', 'url': '/', 'links': {'out': [{'href': '/Products/X?ref=nav', 'kind': 'internal',
                                                            'href_flags': href_flags('/Products/X?ref=nav')}]}},
                 {'id': 'p2', 'url': '/about', 'url_flags': ['case_variants'], 'links': {'out': []}}]
        issues = {i['id']: i for i in _url_hygiene_issues(pages, {'p1': 'r1', 'p2': 'r2'}, ['r1', 'r2'])}
        self.assertEqual(sorted(issues), ['iss_url_case_variant', 'iss_url_query_param_internal_link', 'iss_url_uppercase'])
        self.assertEqual(issues['iss_url_uppercase']['samples'], ['/Products/X?ref=nav'])


if __name__ == '__main__':
    unittest.main()
