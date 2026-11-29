"""UrlStructureCheck (spec C5): every URL rule fires and stays silent, a handle/slug change always comes with its
redirect (Shopify: in the admin entry; WordPress: a redirects.rules code change), non-content Hydrogen routes get
noindex, and PageTechnicalBasicsCheck no longer reports slugs or the trailing slash."""

import json
from pathlib import Path
import tempfile
import unittest

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.change_proposals.change_record_v2 import change_record_v2
from seo_agents.seo_optimization.technical_seo_checks.page_technical_basics_check import PageTechnicalBasicsCheck
from seo_agents.seo_optimization.technical_seo_checks.url_structure_check import UrlStructureCheck, url_findings

from page_context_fixtures import intent_result, page_context, page_record

ROUTES_TS = '''import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("products/:handle", "routes/product.tsx"),
  route("cart", "routes/cart.tsx"),
  route("account/whatsapp-link", "routes/whatsapp-link.tsx"),
  route("sections", "routes/sections.tsx"),
  route("*", "routes/catchall.tsx"),
] satisfies RouteConfig;
'''
CART_TSX = '''import type { Route } from "./+types/cart";

export function meta({ matches }: Route.MetaArgs) {
  return [{ title: "Cart" }];
}

export default function CartRoute() {
  return null;
}
'''
WHATSAPP_TSX = '''import type { Route } from "./+types/whatsapp-link";
export async function action({ request }: Route.ActionArgs) {
  return null;
}
'''
SECTIONS_TSX = 'export function meta() {\n  return [{ name: "robots", content: "noindex, nofollow" }];\n}\n'
CATCHALL_TSX = 'export function loader() {\n  throw new Response("Not Found", { status: 404 });\n}\n'
AGENCY_CONFIG = {'modules': {'redirects': {'enabled': True, 'rules': [], 'log_404': True}}}


def write(root, rel, text):
    path = Path(root) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def rules(url, **kw):
    return {f['rule'] for f in url_findings(url, **kw)}


def run(ctx):
    return UrlStructureCheck().run(ctx, ctx.earlier_results, None)


def v2(change):
    record = change_record_v2(change, ['p1'])
    assert record is not None, change
    assert validate_change({k: v for k, v in record.items() if k != 'check'}) == [], record
    return record


class UrlRuleTest(unittest.TestCase):
    """Each rule: a URL that breaks it and one that does not."""

    def test_uppercase(self):
        self.assertIn('uppercase', rules('/products/Teak-Bowl'))
        self.assertNotIn('uppercase', rules('/products/teak-bowl'))

    def test_separators(self):
        for url in ('/products/teak_bowl', '/products/teak%20bowl', '/products/teak bowl'):
            self.assertIn('separators', rules(url), url)
        self.assertNotIn('separators', rules('/products/teak-bowl'))

    def test_length(self):
        self.assertIn('length', rules('/' + 'a' * 60))
        self.assertNotIn('length', rules('/' + 'a' * 59))

    def test_depth_counts_after_the_platform_prefix(self):
        self.assertIn('depth', rules('/a/b/c/d'))
        self.assertNotIn('depth', rules('/a/b/c'))
        self.assertNotIn('depth', rules('/blogs/news/a/b', platform='shopify-hydrogen'))
        self.assertIn('depth', rules('/blogs/news/a/b/c', platform='shopify-hydrogen'))

    def test_stop_words_unless_the_keyword_needs_them(self):
        self.assertIn('stop_words', rules('/products/the-teak-bowl'))
        self.assertNotIn('stop_words', rules('/products/teak-bowl'))
        self.assertNotIn('stop_words', rules('/products/salt-and-pepper-mill', keyword='salt and pepper mill'))

    def test_keyword_head_term_in_the_handle(self):
        self.assertIn('keyword_missing', rules('/products/item-42', keyword='teak bowl'))
        self.assertNotIn('keyword_missing', rules('/products/teak-bowls', keyword='teak bowl'))
        self.assertNotIn('keyword_missing', rules('/products/item-42'))

    def test_tracking_sort_and_filter_parameters(self):
        self.assertIn('params', rules('/collections/all?utm_source=x'))
        self.assertIn('params', rules('/collections/all?sort_by=price'))
        self.assertNotIn('params', rules('/collections/all?page=2'))

    def test_shopify_handle_length(self):
        self.assertIn('handle_length', rules('/products/' + 'a' * 256, platform='shopify-hydrogen'))
        self.assertNotIn('handle_length', rules('/products/' + 'a' * 255, platform='shopify-hydrogen'))

    def test_root_and_dynamic_patterns_are_skipped(self):
        self.assertEqual(url_findings('/'), [])
        self.assertEqual(url_findings('/products/:Handle_X'), [])

    def test_duplicate_path_content_and_trailing_slash(self):
        pages = {'/collections/bowls/products/teak-bowl': {'http_status': 200}, '/products/teak-bowl': {'http_status': 200},
                 '/about': {'http_status': 200}, '/about/': {'http_status': 200}, '/faq': {'http_status': 200},
                 '/help': {'http_status': 200}, '/contact': {'http_status': 200}}
        site = {'duplicates': [{'page_ids': ['a', 'b'], 'urls': ['/faq', '/help']}]}
        ctx = page_context(page_record('/', title='Home'), site=site, site_items_owner=True, site_pages=pages)
        found = {r['url']: {f['rule'] for f in r['findings']} for r in run(ctx)['data']['urls']}
        self.assertIn('duplicate_path', found['/collections/bowls/products/teak-bowl'])
        self.assertEqual(found['/products/teak-bowl'], set())
        self.assertEqual(found['/about'], {'trailing_slash'})
        self.assertEqual(found['/about/'], {'trailing_slash'})
        self.assertEqual(found['/help'], {'duplicate_content'})
        self.assertEqual(found['/faq'], set())
        self.assertEqual(found['/contact'], set())


class KeywordSourceTest(unittest.TestCase):
    def test_the_keyword_rule_is_silent_with_only_model_hypothesis_keywords(self):
        page = page_record('/products/item-42', title='Teak bowl')
        hypothesis = page_context(page, prior={'intent': intent_result(primary_query='teak bowl', query_source='model-hypothesis')})
        self.assertEqual(run(hypothesis)['data']['urls'][0]['findings'], [])
        researched = page_context(page, prior={'intent': intent_result(primary_query='teak bowl', query_source='keyword_map')})
        self.assertEqual([f['rule'] for f in run(researched)['data']['urls'][0]['findings']], ['keyword_missing'])


class ShopifyTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        write(self.root, 'apps/storefront/package.json', '{"dependencies": {"@shopify/hydrogen": "2026.10.2"}}')
        write(self.root, 'apps/storefront/app/routes.ts', ROUTES_TS)
        write(self.root, 'apps/storefront/app/routes/cart.tsx', CART_TSX)
        write(self.root, 'apps/storefront/app/routes/whatsapp-link.tsx', WHATSAPP_TSX)
        write(self.root, 'apps/storefront/app/routes/sections.tsx', SECTIONS_TSX)
        write(self.root, 'apps/storefront/app/routes/catchall.tsx', CATCHALL_TSX)

    def tearDown(self):
        self.tmp.cleanup()

    def ctx(self, url='/products/Teak_Bowl', **facts):
        return page_context(page_record(url, title='Teak bowl'), repo_root=self.root, fingerprint={'primary': 'hydrogen'},
                            site_items_owner=True, **facts)

    def test_a_bad_handle_is_an_admin_change_with_its_redirect_and_no_routes_ts_edit(self):
        result = run(self.ctx())
        handle = [c for c in result['changes'] if c['field'] == 'url.handle']
        self.assertEqual(len(handle), 1)
        admin = handle[0]['admin']
        self.assertEqual((admin['platform'], admin['resource'], admin['handle'], admin['field'], admin['value']),
                         ('shopify', 'product', 'Teak_Bowl', 'handle', 'teak-bowl'))
        self.assertIn('productUpdate(input: {id: ', admin['command'])
        self.assertIn('urlRedirectCreate(urlRedirect: {path: "/products/Teak_Bowl", target: "/products/teak-bowl"})',
                      admin['command'])
        self.assertLess(admin['mutation'].index('productUpdate'), admin['mutation'].index('urlRedirectCreate'))
        record = v2(handle[0])
        self.assertEqual((record['applier'], record['op'], record['requirement']), ('admin_migration', 'admin_value', 'url'))
        self.assertFalse([c for c in result['changes'] if (c.get('code') or {}).get('file', '').endswith('routes.ts')])

    def test_cart_without_robots_gets_a_noindex_code_change(self):
        result = run(self.ctx('/'))
        noindex = {c['code']['file']: c for c in result['changes'] if c['field'] == 'url.robots_noindex'}
        self.assertEqual(set(noindex), {'apps/storefront/app/routes/cart.tsx', 'apps/storefront/app/routes/whatsapp-link.tsx'})
        cart = noindex['apps/storefront/app/routes/cart.tsx']['code']
        self.assertIn('return [{ name: "robots", content: "noindex, follow" }, { title: "Cart" }];', cart['new_snippet'])
        whatsapp = noindex['apps/storefront/app/routes/whatsapp-link.tsx']['code']['new_snippet']
        self.assertTrue(whatsapp.startswith('export function meta() {\n  return [{ name: "robots", content: "noindex, follow" }];'))
        for change in noindex.values():
            self.assertEqual(v2(change)['op'], 'insert_snippet')
        self.assertTrue(result['data']['routes']['catchall_404'])

    def test_a_soft_404_catchall_and_a_missing_pages_route_are_reported(self):
        write(self.root, 'apps/storefront/app/routes/catchall.tsx', 'export default function X() { return null; }\n')
        result = run(self.ctx('/', site_pages={'/pages/about': {'http_status': 404}}))
        self.assertFalse(result['data']['routes']['catchall_404'])
        self.assertEqual(result['data']['routes']['missing_routes'], ['pages/:handle'])
        self.assertTrue({'url.catchall_404', 'url.missing_route'} <= {a['topic'] for a in result['advice']})

    def test_only_the_site_items_page_emits_fixes(self):
        ctx = page_context(page_record('/products/Teak_Bowl', title='Teak bowl'), repo_root=self.root,
                           fingerprint={'primary': 'hydrogen'}, site_items_owner=False)
        result = run(ctx)
        self.assertEqual(result['changes'], [])
        self.assertEqual({f['rule'] for f in result['data']['urls'][0]['findings']}, {'uppercase', 'separators'})


class WordPressTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        write(self.root, 'agency.config.json', json.dumps(AGENCY_CONFIG, indent=2) + '\n')
        Path(self.root, 'modules').mkdir()

    def tearDown(self):
        self.tmp.cleanup()

    def ctx(self, url='/the-Oak_Chair/'):
        return page_context(page_record(url, title='Oak chair'), repo_root=self.root, fingerprint={'primary': 'wordpress'},
                            site_items_owner=True)

    def test_a_slug_change_yields_a_redirects_rules_code_change_it_depends_on(self):
        result = run(self.ctx())
        changes = {c['field']: c for c in result['changes']}
        self.assertEqual(set(changes), {'url.redirects', 'url.slug'})
        redirect = changes['url.redirects']
        new_config = redirect['code']['new_snippet']
        self.assertIn('"from": "/the-Oak_Chair/"', new_config)
        self.assertIn('"to": "/oak-chair/"', new_config)
        self.assertIn('"status": 301', new_config)
        applied = (Path(self.root) / 'agency.config.json').read_text().replace(redirect['code']['old_snippet'], new_config)
        self.assertEqual(json.loads(applied)['modules']['redirects']['rules'],
                         [{'from': '/the-Oak_Chair/', 'to': '/oak-chair/', 'status': 301}])
        slug = changes['url.slug']
        self.assertEqual(slug['depends_on'], [redirect['id']])
        self.assertEqual((slug['admin']['field'], slug['admin']['value']), ('post_name', 'oak-chair'))
        self.assertIn('--post_name=oak-chair', slug['admin']['command'])
        self.assertEqual(v2(redirect)['applier'], 'code')
        self.assertEqual(v2(slug)['applier'], 'admin_migration')

    def test_the_redirection_plugin_gets_an_import_csv(self):
        Path(self.root, 'wordpress/site/web/app/plugins/redirection').mkdir(parents=True)
        changes = {c['field']: c for c in run(self.ctx())['changes']}
        self.assertEqual(changes['url.redirects']['code']['file'], 'context/seo/admin-migration/redirection-import.csv')
        self.assertEqual(changes['url.redirects']['code']['new_snippet'],
                         'source,target,regex,code\n/the-Oak_Chair/,/oak-chair/,0,301\n')
        self.assertEqual(v2(changes['url.redirects'])['op'], 'create_file')

    def test_no_slug_change_without_a_redirect_location(self):
        (Path(self.root) / 'agency.config.json').write_text('{}\n')
        result = run(self.ctx())
        self.assertEqual(result['changes'], [])
        self.assertIn('url.structure', {a['topic'] for a in result['advice']})


class TechnicalBasicsHandOverTest(unittest.TestCase):
    def test_page_technical_basics_no_longer_reports_slug_or_trailing_slash(self):
        site = {'served': {'trailing_slash': {'with_slash': 200, 'without_slash': 200, 'sample': '/about'}}}
        ctx = page_context(page_record('/Some_Folder/A_Very_Long_Slug', title='X'), site=site, site_items_owner=True)
        topics = {a['topic'] for a in PageTechnicalBasicsCheck().run(ctx, ctx.earlier_results, None)['advice']}
        self.assertFalse(topics & {'technical.slug', 'technical.trailing_slash'})
        self.assertIn('url.trailing_slash', {a['topic'] for a in run(ctx)['advice']})


if __name__ == '__main__':
    unittest.main()
