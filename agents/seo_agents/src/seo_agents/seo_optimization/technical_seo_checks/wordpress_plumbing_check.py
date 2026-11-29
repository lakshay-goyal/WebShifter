"""WordPressPlumbingCheck (spec D6, check id 'wordpress_plumbing'): the agency SEO module and WooCommerce schema gaps.

Runs when the client is the agency WordPress stack (agency.config.json + modules/seo/seo.php). Reports what already
passes, and turns each missing piece into a C1 change carrying old/new snippets taken from the real file:

    wp_paged_canonical    canonicalUrl(): paged canonical drops the query (get_pagenum_link keeps facet params)
    wp_facet_noindex      robots(): noindex, follow on shop / product taxonomy URLs with a facet or sort param
    wp_seo_methods        hasFacetQuery(), productOffer() (itemCondition, #organization seller, return policy),
                          productBrandFallback() (admin Site Title, only when no brand term)
    wp_seo_filters        boot(): the two WooCommerce structured-data filters and the sitemap hygiene filters
                          (no users provider while authors are noindex; sections / design-system pages excluded)
    wp_brand_fallback_flag  agency.config.json settings.seo.product_brand_fallback = true
    wp_product_visibility theme: agency_product_page_visible() so "hide out of stock" never empties a product URL (D7)

After applying, `bun run agency sync` refreshes the generated mu-plugin copy (a local generator, no network call).
Crawl outcomes: one canonical per page, Product JSON-LD with brand + offers.availability on every /product/ URL,
noindex on facet URLs (faceted_navigation_check covers the latter). shippingDetails is advice only.
"""

from __future__ import annotations

import json
import re

from seo_agents.seo_optimization.technical_seo_checks import client_source
from seo_agents.seo_optimization.technical_seo_checks.c1_records import code_change

CHECK_ID = 'wordpress_plumbing'
SYNC_NOTE = ' Then run `bun run agency sync` to refresh wordpress/site/web/app/mu-plugins/agency/modules/seo/seo.php.'

METHODS_PHP = r'''    private function hasFacetQuery(): bool
    {
        foreach (array_keys($_GET) as $key) {
            $key = (string) $key;
            if (in_array($key, ['orderby', 'min_price', 'max_price', 'rating_filter'], true)
                || str_starts_with($key, 'filter_') || str_starts_with($key, 'query_type_')) {
                return true;
            }
        }
        return false;
    }

    public function productOffer(array $offer, \WC_Product $product): array
    {
        $offer['itemCondition'] = 'https://schema.org/NewCondition';
        $offer['seller'] = ['@id' => home_url('/') . '#organization'];
        $returns = function_exists('wc_get_page_permalink') ? wc_get_page_permalink('refund_returns', '') : '';
        if (is_string($returns) && $returns !== '') {
            $offer['hasMerchantReturnPolicy'] = ['@type' => 'MerchantReturnPolicy', 'merchantReturnLink' => esc_url_raw($returns)];
        }
        return $offer;
    }

    public function productBrandFallback(array $markup, $product): array
    {
        if (empty($markup['brand']) && (bool) agency_config('seo', 'product_brand_fallback', true)) {
            $markup['brand'] = ['@type' => 'Brand', 'name' => (string) get_bloginfo('name', 'display')];
        }
        return $markup;
    }

'''

FILTERS_PHP = r'''
        add_filter('woocommerce_structured_data_product_offer', [$this, 'productOffer'], 10, 2);
        add_filter('woocommerce_structured_data_product', [$this, 'productBrandFallback'], 30, 2);
        add_filter('wp_sitemaps_add_provider', fn ($provider, string $name) =>
            ($name === 'users' && (bool) agency_config('seo', 'noindex_author', true)) ? false : $provider, 10, 2);
        add_filter('wp_sitemaps_posts_query_args', function (array $args, string $postType): array {
            if ($postType === 'page') {
                $ids = array_filter(array_map(fn ($slug) => get_page_by_path($slug)?->ID, ['sections', 'design-system']));
                $args['post__not_in'] = array_merge($args['post__not_in'] ?? [], $ids);
            }
            return $args;
        }, 10, 2);'''

FACET_RULE_PHP = '''        if (function_exists('is_shop') && (is_shop() || is_product_taxonomy()) && $this->hasFacetQuery()) {
            $robots['noindex'] = true;
            $robots['follow'] = true;
        }

'''

VISIBILITY_PHP = '''
function agency_product_page_visible(\\WC_Product $product): bool
{
    if ($product->is_visible()) { return true; }
    return is_singular('product') && get_queried_object_id() === $product->get_id()
        && $product->get_status() === 'publish' && $product->get_catalog_visibility() !== 'hidden';
}
'''


class WordPressPlumbingCheck:
    name = CHECK_ID

    def __init__(self, repo_root):
        self.root = repo_root
        self.layout = client_source.wordpress_layout(repo_root)
        self.changes, self.findings, self.passing = [], [], []

    def run(self, model_pages=()):
        seo_rel = self.layout.get('seo')
        if not seo_rel or 'config' not in self.layout:
            return {'check': CHECK_ID, 'applicable': False, 'changes': [], 'findings': [], 'passing': []}
        seo = client_source.read_text(self.root, seo_rel) or ''
        self.module(seo_rel, seo)
        self.config_flag()
        self.theme_visibility()
        self.crawl(model_pages or [])
        self.findings.append({'check': CHECK_ID, 'rule': 'wp_shipping_details', 'severity': 'info',
                              'message': 'Offer.shippingDetails is not emitted: it needs Woo shipping-zone rates per '
                                         'country; add them in WooCommerce > Settings > Shipping first (admin).'})
        return {'check': CHECK_ID, 'applicable': True, 'changes': self.changes, 'findings': self.findings,
                'passing': self.passing}

    def _change(self, rule, file, old, new, rationale, field, severity='major', op='replace_snippet', depends=None):
        change = code_change(rule=rule, repo_root=self.root, file=file, old_snippet=old, new_snippet=new, op=op,
                             requirement='url', severity=severity, field=field, rationale=rationale,
                             depends_on=depends)
        self.changes.append(change)
        return change

    def module(self, rel, seo):
        for label, needle in (('single canonical (core rel_canonical removed)', 'rel_canonical'),
                              ('noindex on 404 / search / author', 'is_author()'),
                              ('JSON-LD graph', 'function jsonLd'), ('robots.txt extras', 'function robotsTxt')):
            if needle in seo:
                self.passing.append(label)
        paged = re.search(r"\$url = get_pagenum_link\(\$paged, false\);\n(\s*)return is_string\(\$url\) \? \$url : '';", seo)
        if paged and 'strtok($url' not in seo:
            old = paged.group(0)
            self._change('wp_paged_canonical', rel, old, old.replace("? $url : ''", "? strtok($url, '?') : ''"),
                         'Paged canonicals keep the facet query (get_pagenum_link keeps it): /shop/page/2/?orderby=price '
                         'canonicalizes to itself.' + SYNC_NOTE, 'head.canonical')
        methods = None
        if 'function productOffer' not in seo and 'function hasFacetQuery' not in seo:
            anchor = '    public function robots(array $robots): array\n'
            if seo.count(anchor) == 1:
                methods = self._change('wp_seo_methods', rel, anchor, METHODS_PHP + anchor,
                                       'Facet detection plus the WooCommerce Product schema gaps: itemCondition, the '
                                       '#organization seller, the return policy and a brand fallback.' + SYNC_NOTE,
                                       'structured_data.product', op='insert_snippet')
        if 'hasFacetQuery()' not in seo.replace('function hasFacetQuery()', ''):
            body = re.search(r"(public function robots\(array \$robots\): array\n.*?)(        return \$robots;\n    \})", seo, re.S)
            if body and seo.count(body.group(2)) >= 1:
                tail = body.group(0)[-400:]
                if seo.count(tail) == 1:
                    insert_at = tail.rindex('        return $robots;')
                    self._change('wp_facet_noindex', rel, tail, tail[:insert_at] + FACET_RULE_PHP + tail[insert_at:],
                                 'WooCommerce sort and filter URLs are indexable duplicates of the shop.' + SYNC_NOTE,
                                 'head.robots', depends=[methods['id']] if methods else None)
        if 'woocommerce_structured_data_product_offer' not in seo:
            anchor = "        add_filter('wp_sitemaps_enabled', [$this, 'sitemapEnabled']);"
            if seo.count(anchor) == 1:
                self._change('wp_seo_filters', rel, anchor, anchor + FILTERS_PHP,
                             'Registers the Product schema filters and drops the users sitemap and the internal pages '
                             '(both noindex) from wp-sitemap.xml.' + SYNC_NOTE, 'boot',
                             op='insert_snippet', depends=[methods['id']] if methods else None)

    def config_flag(self):
        rel = self.layout['config']
        text = client_source.read_text(self.root, rel) or ''
        if 'product_brand_fallback' in text:
            return
        match = re.search(r'("noindex_author"\s*:\s*(?:true|false))', text)
        if match and text.count(match.group(1)) == 1:
            self._change('wp_brand_fallback_flag', rel, match.group(1), match.group(1) + ',\n      "product_brand_fallback": true',
                         'Product JSON-LD has no brand when no product_brand term is set; the fallback uses the admin '
                         'Site Title (assign real brands in Products > Brands, see the admin migration).',
                         'settings.seo.product_brand_fallback', severity='minor', op='set_json')

    def theme_visibility(self):
        theme = self.layout.get('theme')
        if not theme:
            return
        store_rel = f'{theme}/inc/storefront.php'
        store = client_source.read_text(self.root, store_rel)
        if store is None or 'function agency_product_page_visible' in store:
            return
        first = store.split('\n', 1)[0] + '\n'
        if not first.startswith('<?php') or store.count(first) != 1:
            return
        helper = self._change('wp_product_visibility', store_rel, first, first + VISIBILITY_PHP,
                              '"Hide out of stock items" makes is_visible() false, so the product URL serves a 200 '
                              'with an empty main area (soft 404, no Product JSON-LD).', 'template.visibility',
                              op='insert_snippet')
        for section in ('sections/product-details.php', 'sections/product-gallery.php'):
            rel = f'{theme}/{section}'
            text = client_source.read_text(self.root, rel) or ''
            old = '!$product->is_visible()'
            if text.count(old) == 1:
                self._change('wp_product_visibility', rel, old, '!agency_product_page_visible($product)',
                             'Catalog hiding applies to listings only, never to the product page itself.',
                             'template.visibility', depends=[helper['id']])

    def crawl(self, model_pages):
        for page in model_pages:
            canon = (page.get('head') or {}).get('canonical')
            count = canon.get('count') if isinstance(canon, dict) else None
            if isinstance(count, int) and count > 1:
                self.findings.append({'check': CHECK_ID, 'rule': 'wp_canonical_count', 'severity': 'high',
                                      'url': page.get('url'), 'message': f'{count} canonical tags'})
            if not re.match(r'^/product/[^/:]+/?$', page.get('url') or ''):
                continue
            nodes = [n for n in _jsonld_nodes(page.get('structured_data') or (page.get('head') or {}).get('json_ld'))
                     if 'Product' in (n.get('@type') if isinstance(n.get('@type'), list) else [n.get('@type')])]
            if not nodes:
                self.findings.append({'check': CHECK_ID, 'rule': 'wp_product_schema_missing', 'severity': 'high',
                                      'url': page['url'], 'message': 'no Product JSON-LD (hidden out-of-stock product? '
                                                                     'see wp_product_visibility)'})
                continue
            product = nodes[0]
            offers = product.get('offers')
            offers = offers[0] if isinstance(offers, list) and offers else offers
            if not product.get('brand'):
                self.findings.append({'check': CHECK_ID, 'rule': 'wp_product_brand', 'severity': 'medium',
                                      'url': page['url'], 'fix': ['admin: assign a brand in Products > Brands',
                                                                  'code: productBrandFallback filter (wp_seo_methods)'],
                                      'message': 'Product JSON-LD has no brand'})
            if not isinstance(offers, dict) or not offers.get('availability'):
                self.findings.append({'check': CHECK_ID, 'rule': 'wp_offer_availability', 'severity': 'medium',
                                      'url': page['url'], 'message': 'Product offers carry no availability'})


def _jsonld_nodes(blocks):
    out = []
    for block in blocks or []:
        data = block.get('data', block) if isinstance(block, dict) else block
        if isinstance(data, str):
            try:
                data = json.loads(data)
            except ValueError:
                continue
        items = data if isinstance(data, list) else [data]
        for item in items:
            if isinstance(item, dict):
                out += [n for n in item.get('@graph', []) if isinstance(n, dict)] if '@graph' in item else [item]
    return out


def check_wordpress_plumbing(repo_root, model_pages=()):
    return WordPressPlumbingCheck(repo_root).run(model_pages)
