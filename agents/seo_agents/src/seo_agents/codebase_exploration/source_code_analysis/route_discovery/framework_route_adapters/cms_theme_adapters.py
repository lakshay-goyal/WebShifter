"""Route adapters for CMS themes: Shopify (JSON + Liquid templates), WordPress classic and block themes (template
hierarchy), and Ghost (Handlebars theme templates).

    shopify_routes()    templates/<name>[.<variant>].json|liquid -> Shopify URLs (JSON wins over Liquid)
    wordpress_routes()  theme roots -> one row per template stem (wordpress_template_urls.template_url: WooCommerce
                        bases, posts page, customTemplates variants), index.php fallbacks
    ghost_routes()      top-level *.hbs theme templates -> Ghost URLs
"""

from __future__ import annotations

from dataclasses import replace
import posixpath
import re
from pathlib import PurePosixPath

from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.route_rows_and_file_routing import route_row_record
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.wordpress_template_urls import (custom_templates, permalink_context, template_url,
                                                                                                                wordpress_declared_pages)
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.wordpress_plugin_routes import wordpress_plugin_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.wordpress_theme_discovery import wordpress_theme_roots


SHOPIFY_URLS = {
    'index': '/', 'product': '/products/:handle', 'collection': '/collections/:handle', 'list-collections': '/collections',
    'page': '/pages/:handle', 'blog': '/blogs/:blog', 'article': '/blogs/:blog/:article', 'cart': '/cart',
    'search': '/search', '404': '/404', 'password': '/password',
}


def shopify_routes(files):
    rows = []
    for path in sorted(files):
        match = re.match(r'^(?:(.*)/)?templates/([\w\-]+)(?:\.([\w\-]+))?\.(json|liquid)$', path)
        if not match:
            continue
        name, variant = match.group(2), match.group(3)
        if name not in SHOPIFY_URLS:
            continue
        url = SHOPIFY_URLS[name]
        kind = 'not-found' if name == '404' else 'utility' if name in {'cart', 'password'} else 'page'
        if variant:
            url += '?view=' + variant
            kind = 'alternate-template'
        # JSON template wins over a same-named Liquid template (Shopify's precedence).
        if path.endswith('.liquid') and path[:-7] + '.json' in files:
            continue
        rows.append(route_row_record(url, path, 'shopify-theme', kind=kind))
    return rows


def _theme_templates(files, theme):
    """stem -> path of one theme's templates: top-level PHP templates, then block templates/*.html (which win)."""
    prefix = theme + '/' if theme else ''
    names = {PurePosixPath(p).stem: p for p in files if p.startswith(prefix) and posixpath.dirname(p) == theme and p.endswith('.php')}
    names.update({PurePosixPath(p).stem: p for p in files if p.startswith(prefix + 'templates/') and p.endswith('.html')})
    return names


def wordpress_routes(files, context=None):
    """URL rows of every theme root in `files` (template hierarchy, WooCommerce aware; see wordpress_template_urls).

    context: PermalinkContext (default: read from agency.config.json / PHP literals in `files`). Template variants
    (theme.json customTemplates, product-search-results) and notes (taxonomy-product_attribute) yield no page URL;
    they are recorded as kind 'variant' / 'note' rows that the manifest keeps out of the page list."""
    context = context or permalink_context(files)
    rows = []
    theme_roots = sorted({posixpath.dirname(p) for p in files if re.search(r'(?:^|/)style\.css$', p)
                          and re.search(r'(?i)Theme Name\s*:', files[p])}) or sorted(
        {posixpath.dirname(p) for p in files if re.search(r'(?:^|/)(?:index\.php|theme\.json)$', p)})
    for theme in theme_roots or ['']:
        prefix = theme + '/' if theme else ''
        names = _theme_templates(files, theme)
        variants = custom_templates(files.get(prefix + 'theme.json'))
        if not names.get('front-page'):
            home = names.get('home') or names.get('index')
            if home:
                rows.append(route_row_record('/', home, 'wordpress-template-hierarchy'))
        elif names.get('home') and not context.posts_page_slug:
            # A static front page without a declared posts page: WordPress's conventional blog page.
            context = replace(context, posts_page_slug='blog')
        for stem, path in sorted(names.items()):
            if stem == 'home' and not names.get('front-page'):
                continue
            url, kind = template_url(stem, context, variants)
            if kind == 'variant':
                rows.append(route_row_record(url or '/:page', path, 'wordpress-template-hierarchy', kind='variant',
                                             template_variant=stem))
            elif kind == 'note':
                rows.append(route_row_record('/:filter', path, 'wordpress-template-hierarchy', kind='note',
                                             note='product attribute archive: rendered as ?filter_<attr>= on the shop, not a URL'))
            elif url:
                rows.append(route_row_record(url, path, 'wordpress-template-hierarchy', kind=kind))
        if not names.get('single') and not names.get('singular') and names.get('index'):
            rows.append(route_row_record('/:post', names['index'], 'wordpress-template-hierarchy', fallback=True))
        if not names.get('page') and not names.get('singular') and names.get('index'):
            rows.append(route_row_record('/:page', names['index'], 'wordpress-template-hierarchy', fallback=True))
    return rows


def _merge_declared_pages(rows, declared):
    """Declared pages (agency.config.json) not already a template row; a matching template row is marked concrete."""
    by_url = {row['url']: row for row in rows if not row['is_dynamic'] and row['kind'] in {'page', 'archive'}}
    fresh = []
    for item in declared:
        existing = by_url.get(item['url'])
        if existing is not None:
            existing.update(instance_status='concrete', declared_in=item['declared_in'], title=item['title'])
        else:
            fresh.append(item)
    return fresh


def wordpress_site_routes(files, paths=None):
    """(rows, theme roots) for a WordPress site over the whole repository.

    Theme roots are discovered repo-wide (wordpress_theme_discovery): a theme kept outside the Bedrock root and
    bind-mounted by compose is still the active one. Rows carry repo-relative template paths: the active theme's
    template hierarchy, agency.config.json `site.pages` instances and plugin / theme PHP registrations."""
    themes = wordpress_theme_roots(files, paths)
    active = [t for t in themes if t['active']] or themes[:1]
    context = permalink_context(files)
    rows, roots = [], []
    for theme in active:
        root = theme['root']
        prefix = root + '/' if root else ''
        sub = {p[len(prefix):]: t for p, t in files.items() if p.startswith(prefix)} if prefix else files
        for item in wordpress_routes(sub, context):
            rows.append({**item, 'template': prefix + item['template'] if item.get('template') else item.get('template'),
                         'theme_root': root})
        templates = {stem: prefix + path for stem, path in _theme_templates(sub, '').items()}
        rows += _merge_declared_pages(rows, wordpress_declared_pages(files, root, templates))
        rows += wordpress_plugin_routes(files, root)
        roots.append(root)
    if not active:
        rows = wordpress_routes(files, context) + wordpress_declared_pages(files) + wordpress_plugin_routes(files)
    return rows, roots


def ghost_routes(files):
    mapping = {'index': '/', 'home': '/', 'post': '/:slug', 'page': '/:page', 'tag': '/tag/:slug', 'author': '/author/:slug'}
    rows = []
    for path in sorted(files):
        stem = PurePosixPath(path).stem
        if path.endswith('.hbs') and posixpath.dirname(path) in {'', '.'} and stem in mapping:
            if stem == 'index' and 'home.hbs' in files:
                continue
            rows.append(route_row_record(mapping[stem], path, 'ghost-theme'))
    return rows
