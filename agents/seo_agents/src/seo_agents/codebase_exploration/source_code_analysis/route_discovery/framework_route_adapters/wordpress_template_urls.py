"""WordPress template stem -> URL pattern, driven by the permalink settings (WooCommerce aware).

    WOO_DEFAULTS                 WooCommerce's default bases: /shop, /product/<slug>, /product-category/<slug>, /product-tag/<slug>
    PermalinkContext             shop / product / category / tag bases + the posts page slug
    permalink_context(files)     PermalinkContext from agency.config.json and `woocommerce_permalinks` PHP option literals
    custom_templates(text)       names of theme.json `customTemplates` (page variants, not page slugs)
    template_url(stem, ctx, custom)  (url pattern | None, kind | None) for one template file stem
    sanitize_title(title)        WordPress sanitize_title(): lowercase, spaces -> '-', punctuation stripped
    wordpress_declared_pages(files, theme_root, templates)  concrete page rows from agency.config.json `site.pages`
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass

from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.route_rows_and_file_routing import route_row_record


WOO_DEFAULTS = {'shop_base': 'shop', 'product_base': 'product', 'category_base': 'product-category', 'tag_base': 'product-tag'}
AGENCY_CONFIG = 'agency.config.json'


@dataclass(frozen=True)
class PermalinkContext:
    """The URL bases a WordPress + WooCommerce site uses. posts_page_slug is the blog page when a front page is set."""

    shop_base: str = WOO_DEFAULTS['shop_base']
    product_base: str = WOO_DEFAULTS['product_base']
    category_base: str = WOO_DEFAULTS['category_base']
    tag_base: str = WOO_DEFAULTS['tag_base']
    posts_page_slug: str | None = None
    permalink_structure: str | None = None


def sanitize_title(title):
    """WordPress sanitize_title(): accents removed, lowercase, whitespace -> '-', other punctuation stripped."""
    text = unicodedata.normalize('NFKD', str(title)).encode('ascii', 'ignore').decode()
    text = re.sub(r'[^\w\s-]', '', text.lower()).replace('_', '-')
    return re.sub(r'[\s-]+', '-', text).strip('-')


def agency_site_settings(files):
    """The `site` object of agency.config.json at the repo root ({} when absent or unreadable)."""
    try:
        document = json.loads(files.get(AGENCY_CONFIG) or '{}')
    except ValueError:
        return {}
    site = document.get('site') if isinstance(document, dict) else None
    return site if isinstance(site, dict) else {}


WOO_PERMALINK_KEY = re.compile(r"""['"](product_base|category_base|tag_base)['"]\s*=>\s*['"]([^'"]*)['"]""")


def permalink_context(files):
    """PermalinkContext from agency.config.json (postsPage, permalinkStructure) and PHP literals that set
    `woocommerce_permalinks` (product_base / category_base / tag_base) or a `shop_page` slug."""
    site = agency_site_settings(files)
    values = dict(WOO_DEFAULTS)
    for path, text in sorted(files.items()):
        if not path.endswith('.php') or 'woocommerce_permalinks' not in text or '/vendor/' in path:
            continue
        for key, value in WOO_PERMALINK_KEY.findall(text):
            value = value.strip('/').split('/')[-1] if value.strip('/') else ''
            if value and '%' not in value:
                values[key] = value
    posts_page = site.get('postsPage')
    front_page = site.get('frontPage')
    return PermalinkContext(posts_page_slug=sanitize_title(posts_page) if posts_page and front_page else None,
                            permalink_structure=site.get('permalinkStructure'), **values)


def custom_templates(theme_json_text):
    """Names of the theme.json `customTemplates` (e.g. page-full-width): page template variants, not URLs."""
    try:
        document = json.loads(theme_json_text or '{}')
    except ValueError:
        return set()
    entries = document.get('customTemplates') if isinstance(document, dict) else None
    return {entry.get('name') for entry in entries or [] if isinstance(entry, dict) and entry.get('name')}


def template_url(stem, ctx, custom_templates=frozenset()):
    """(url pattern, kind) for one template file stem; (None, 'variant') for a customTemplates page variant;
    (None, None) when the stem is not a routable template (parts, patterns, unknown stems)."""
    if stem.startswith('page-') and stem in custom_templates:
        return None, 'variant'
    table = {
        'front-page': ('/', 'page'), 'page': ('/:page', 'page'), 'single': ('/:post', 'page'), 'singular': ('/:post', 'page'),
        'single-product': (f'/{ctx.product_base}/:slug', 'page'), 'archive-product': (f'/{ctx.shop_base}', 'archive'),
        'taxonomy-product_cat': (f'/{ctx.category_base}/:slug', 'archive'),
        'taxonomy-product_tag': (f'/{ctx.tag_base}/:slug', 'archive'),
        'taxonomy-product_attribute': (None, 'note'),
        'search': ('/search/:query', 'utility'), 'product-search-results': ('/search/:query', 'variant'),
        'order-confirmation': ('/checkout/order-received/:id', 'utility'), '404': ('/404', 'not-found'),
        'archive': ('/:archive', 'archive'),
        'home': (f'/{ctx.posts_page_slug}' if ctx.posts_page_slug else '/', 'archive'),
    }
    if stem in table:
        return table[stem]
    if stem in {'category', 'tag', 'author'}:
        return f'/{stem}/:{stem}', 'archive'
    if stem.startswith(('category-', 'tag-')):
        kind, _, slug = stem.partition('-')
        return f'/{kind}/{slug}', 'archive'
    if stem.startswith('page-') and not stem.startswith('page-templates'):
        return '/' + stem[5:], 'page'
    if stem.startswith('single-'):
        return f'/{stem[7:]}/:slug', 'page'
    if stem.startswith('archive-'):
        return f'/{stem[8:]}', 'archive'
    return None, None


def wordpress_declared_pages(files, theme_root='', templates=None):
    """Concrete page rows from agency.config.json `site.pages` (+ frontPage -> '/'), slug = sanitize_title(title).

    templates: stem -> template path of the active theme; a page uses page-<slug> when it exists, else page."""
    site = agency_site_settings(files)
    templates = templates or {}
    front_page = site.get('frontPage')
    rows = []
    for title in site.get('pages') or []:
        if not isinstance(title, str) or not title.strip():
            continue
        slug = sanitize_title(title)
        url = '/' if front_page and sanitize_title(front_page) == slug else '/' + slug
        template = (templates.get('front-page') if url == '/' else None) or templates.get('page-' + slug) or templates.get('page')
        rows.append(route_row_record(url, template, 'wordpress-declared-pages', discovered_by='agency-config',
                                     instance_status='concrete', declared_in=AGENCY_CONFIG, title=title))
    return rows
