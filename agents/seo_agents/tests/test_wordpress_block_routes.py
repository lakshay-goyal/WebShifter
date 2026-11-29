"""B5: WordPress block theme + WooCommerce routing (theme outside the Bedrock root, permalinks, agency.config pages)."""

import json
import unittest

from seo_agents.codebase_exploration.site_model.url_manifest import build_manifest
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.framework_detection import detect_frameworks
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.cms_theme_adapters import wordpress_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.framework_route_adapter_factory import adapter_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.wordpress_plugin_routes import wordpress_plugin_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.wordpress_template_urls import (
    PermalinkContext, permalink_context, sanitize_title, template_url)
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.wordpress_theme_discovery import wordpress_theme_roots


THEME = 'wordpress/themes/agency-block-theme'
STEMS = ['front-page', 'home', 'index', 'page', 'single', 'single-product', 'archive-product', 'taxonomy-product_cat',
         'taxonomy-product_tag', 'taxonomy-product_attribute', 'page-cart', 'page-checkout', 'page-my-account',
         'page-full-width', 'search', 'product-search-results', 'order-confirmation', '404']
COMPOSE = """services:
  wordpress:
    volumes:
      - ./wordpress/site:/var/www/html
      - ./wordpress/themes/agency-block-theme:/var/www/html/web/app/themes/agency-block-theme
"""
FORMS = """<?php
final class Forms {
    private function registerSubmissionType(): void
    {
        register_post_type('agency_submission', [
            'labels' => ['name' => __('Form submissions', 'agency-forms')],
            'public' => false,
            'publicly_queryable' => false,
            'rewrite' => false,
        ]);
    }
}
"""


def wp_block_woo_files():
    files = {
        'agency.config.json': json.dumps({'site': {
            'pages': ['Home', 'Collections', 'Cart', 'Checkout', 'My Account', 'Wishlist', 'Privacy Policy'],
            'frontPage': 'Home', 'postsPage': 'Journal', 'permalinkStructure': '/%postname%/'}}),
        'compose.yaml': COMPOSE,
        'package.json': '{"name": "agency-wp", "private": true}',
        'wordpress/site/composer.json': '{"require": {"roots/wordpress": "^6.6"}}',
        'wordpress/site/web/wp-config.php': '<?php require_once __DIR__ . "/../config/application.php";',
        f'{THEME}/style.css': '/*\nTheme Name: Agency Block Theme\n*/',
        f'{THEME}/theme.json': json.dumps({'version': 3, 'customTemplates': [
            {'name': 'page-full-width', 'title': 'Full width page', 'postTypes': ['page']}]}),
        f'{THEME}/parts/header.html': '<!-- wp:group --><div></div><!-- /wp:group -->',
        # The bundled default theme inside the Bedrock install: present, never the active one.
        'wordpress/site/web/app/themes/twentytwentyfive/style.css': '/*\nTheme Name: Twenty Twenty-Five\n*/',
        'wordpress/site/web/app/themes/twentytwentyfive/theme.json': '{"version": 3}',
        'wordpress/site/web/app/themes/twentytwentyfive/templates/index.html': '<!-- wp:query /-->',
        'modules/forms/forms.php': FORMS,
    }
    for stem in STEMS:
        files[f'{THEME}/templates/{stem}.html'] = f'<!-- wp:template-part {{"slug":"header"}} /-->\n<!-- wp:post-content /-->\n<!-- {stem} -->'
    return files


def snapshot(files):
    return {'files': files, 'inventory': [{'path': p, 'kind': 'file'} for p in files], 'assets': {}}


class WordPressBlockThemeRoutingTest(unittest.TestCase):
    def setUp(self):
        self.files = wp_block_woo_files()
        self.fingerprint = detect_frameworks(snapshot(self.files))

    def test_block_theme_is_primary_with_bedrock_runtime_root(self):
        self.assertEqual(self.fingerprint['primary'], 'wordpress-block-theme')
        self.assertEqual(self.fingerprint['needs_runtime'], 'wordpress')
        self.assertEqual(self.fingerprint['runtime_root'], 'wordpress/site')

    def test_theme_roots_bind_mounted_theme_is_active_default_theme_is_not(self):
        roots = {t['root']: t for t in wordpress_theme_roots(self.files)}
        self.assertTrue(roots[THEME]['active'])
        self.assertEqual(roots[THEME]['kind'], 'block')
        self.assertFalse(roots['wordpress/site/web/app/themes/twentytwentyfive']['active'])

    def test_manifest_has_woo_and_declared_pages(self):
        rows, adapter = adapter_routes(self.files, self.fingerprint)
        self.assertEqual(adapter, f'wordpress_routes@{THEME}')
        urls = {r['url'] for r in rows}
        self.assertTrue({'/shop', '/product/:slug', '/product-category/:slug', '/product-tag/:slug', '/cart', '/checkout',
                         '/my-account', '/journal', '/search/:query', '/404', '/collections', '/wishlist',
                         '/privacy-policy'} <= urls, urls)
        pages, notes = build_manifest(snapshot(self.files), self.fingerprint)
        by_url = {p['url']: p for p in pages}
        self.assertNotIn('/full-width', by_url)
        self.assertNotIn('/product-search-results', by_url)
        self.assertNotIn('/product', by_url)
        self.assertEqual(by_url['/collections']['discovered_by'], ['agency-config'])
        self.assertEqual(by_url['/collections']['instance_status'], 'concrete')
        self.assertEqual(by_url['/collections']['template'], f'{THEME}/templates/page.html')
        self.assertEqual(by_url['/cart']['template'], f'{THEME}/templates/page-cart.html')
        self.assertEqual(by_url['/cart']['instance_status'], 'concrete')
        self.assertTrue(all((p.get('template') or '').startswith(f'{THEME}/templates/') for p in pages),
                        [p['template'] for p in pages])
        excluded = {(e['url'], e.get('reason')) for e in notes['excluded']}
        self.assertIn(('/agency_submission', 'non-public-post-type'), excluded)
        self.assertNotIn('/agency_submission', by_url)
        variants = [e for e in notes['excluded'] if e['kind'] == 'variant']
        self.assertTrue(any(e['template'].endswith('page-full-width.html') for e in variants))

    def test_classic_theme_template_hierarchy_unchanged(self):
        wp = {r['url'] for r in wordpress_routes({'style.css': '/* Theme Name: T */', 'index.php': '', 'front-page.php': '',
                                                  'home.php': '', 'archive-recipe.php': ''})}
        self.assertTrue({'/', '/blog', '/recipe', '/:post', '/:page'} <= wp)


class WordPressTemplateUrlTest(unittest.TestCase):
    def test_template_table_follows_permalink_bases(self):
        ctx = PermalinkContext(shop_base='store', product_base='item', posts_page_slug='news')
        self.assertEqual(template_url('archive-product', ctx), ('/store', 'archive'))
        self.assertEqual(template_url('single-product', ctx), ('/item/:slug', 'page'))
        self.assertEqual(template_url('home', ctx), ('/news', 'archive'))
        self.assertEqual(template_url('page-landing', ctx, {'page-landing'}), (None, 'variant'))
        self.assertEqual(template_url('page-about', ctx), ('/about', 'page'))
        self.assertEqual(template_url('taxonomy-product_attribute', ctx), (None, 'note'))

    def test_woocommerce_permalinks_literal_overrides_defaults(self):
        files = {'modules/shop/setup.php': "update_option('woocommerce_permalinks', ['product_base' => '/item', 'category_base' => 'kind']);"}
        ctx = permalink_context(files)
        self.assertEqual((ctx.product_base, ctx.category_base, ctx.tag_base), ('item', 'kind', 'product-tag'))

    def test_sanitize_title(self):
        self.assertEqual(sanitize_title('My Account'), 'my-account')
        self.assertEqual(sanitize_title("Privacy & Policy!"), 'privacy-policy')
        self.assertEqual(sanitize_title('Café Menu'), 'cafe-menu')

    def test_plugin_routes_public_types_endpoints_and_rewrite_gaps(self):
        files = {'modules/events/events.php': """<?php
register_post_type('event', ['public' => true, 'has_archive' => true, 'rewrite' => ['slug' => 'events']]);
register_taxonomy('venue', 'event', ['public' => true]);
add_rewrite_endpoint('print', EP_PAGES);
add_rewrite_rule('^tickets/([0-9]+)/?$', 'index.php?ticket=$matches[1]', 'top');
"""}
        rows = {(r['url'], r['kind']) for r in wordpress_plugin_routes(files)}
        self.assertTrue({('/events/:slug', 'page'), ('/events', 'archive'), ('/venue/:slug', 'archive'),
                         ('/:page/print', 'page'), ('/:rewrite', 'gap')} <= rows, rows)


if __name__ == '__main__':
    unittest.main()
