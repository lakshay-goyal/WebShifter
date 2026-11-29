"""FrameworkRouteAdapterFactory over the ROUTE_ADAPTERS_BY_FRAMEWORK registry, monorepo dispatch and the FrameworkRouteAdapters tool.

`adapter_routes(files, fingerprint, adapter_factory)` runs the adapter of every detected framework (per package root
in monorepos), adds SPA pathname / nav seeds and data-driven link instances, and de-duplicates the rows. Every
registry read goes through the injected FrameworkRouteAdapterFactory (default: one over ROUTE_ADAPTERS_BY_FRAMEWORK).
Unknown stacks fall back to the generic routes skill (`route_discovery/signal_profile_route_discovery.py`).

    RouteAdapterRegistration      one registry entry: the adapter function + emits_data_link_instances flag
    ROUTE_ADAPTERS_BY_FRAMEWORK   framework fingerprint name -> RouteAdapterRegistration
    FrameworkRouteAdapterFactory  supports(framework), create(framework), emits_data_link_instances(framework)
    adapter_routes()              rows of every detected framework, de-duplicated, + the adapter name
    FrameworkRouteAdapters        the tool (adapter_factory injected through the constructor)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.cms_theme_adapters import ghost_routes, shopify_routes, wordpress_routes, wordpress_site_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.declared_spa_router_adapters import angular_template, spa_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.dynamic_route_instances import data_link_instances
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.route_rows_and_file_routing import file_routes, route_row_record
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.file_system_router_adapters import astro_routes, next_routes, nuxt_routes, remix_routes, sveltekit_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.react_router_config_routes import react_router_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.router_less_spa_route_seeds import nav_literal_routes, pathname_routes
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.server_framework_adapters import (django_routes, express_routes, flask_routes, laravel_routes, rails_routes,
                                           razor_routes)
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.static_site_generator_adapters import (docs_routes, eleventy_routes, gatsby_routes, hugo_routes, jekyll_routes,
                                                static_routes)


@dataclass(frozen=True)
class RouteAdapterRegistration:
    """One ROUTE_ADAPTERS_BY_FRAMEWORK entry.

    adapter                     files -> URL rows for this framework
    emits_data_link_instances   True for file-system / SSG routers whose dynamic routes are filled from data files
                                (data_link_instances() adds those concrete URLs; SPA frameworks always get them)."""

    adapter: Callable
    emits_data_link_instances: bool = False


# Registry: framework fingerprint name -> RouteAdapterRegistration. The one place to add a framework (Open/Closed);
# `FrameworkRouteAdapterFactory().create(framework)` looks one up.
ROUTE_ADAPTERS_BY_FRAMEWORK = {
    'next': RouteAdapterRegistration(next_routes, emits_data_link_instances=True),
    'nuxt': RouteAdapterRegistration(nuxt_routes, emits_data_link_instances=True),
    'sveltekit': RouteAdapterRegistration(sveltekit_routes, emits_data_link_instances=True),
    'astro': RouteAdapterRegistration(astro_routes, emits_data_link_instances=True),
    'remix': RouteAdapterRegistration(react_router_routes, emits_data_link_instances=True),
    'shopify-hydrogen': RouteAdapterRegistration(react_router_routes, emits_data_link_instances=True),
    'gatsby': RouteAdapterRegistration(gatsby_routes, emits_data_link_instances=True),
    'docusaurus': RouteAdapterRegistration(
        lambda f: docs_routes(f) + file_routes(f, 'src/pages/', {'.js', '.jsx', '.tsx', '.md', '.mdx'}, 'docusaurus-pages')),
    'vitepress': RouteAdapterRegistration(lambda f: docs_routes(f, 'docs/', 'vitepress') or docs_routes(f, '', 'vitepress')),
    'eleventy': RouteAdapterRegistration(eleventy_routes),
    'jekyll': RouteAdapterRegistration(jekyll_routes),
    'hugo': RouteAdapterRegistration(hugo_routes),
    'shopify-theme': RouteAdapterRegistration(shopify_routes),
    'wordpress-theme': RouteAdapterRegistration(wordpress_routes),
    'wordpress-block-theme': RouteAdapterRegistration(wordpress_routes),
    'ghost-theme': RouteAdapterRegistration(ghost_routes),
    'django': RouteAdapterRegistration(django_routes),
    'flask': RouteAdapterRegistration(flask_routes),
    'fastapi': RouteAdapterRegistration(flask_routes),
    'laravel': RouteAdapterRegistration(laravel_routes),
    'rails': RouteAdapterRegistration(rails_routes),
    'express': RouteAdapterRegistration(express_routes),
    'aspnet': RouteAdapterRegistration(razor_routes),
    'static-html': RouteAdapterRegistration(static_routes),
    'react-spa': RouteAdapterRegistration(spa_routes),
    'vue-spa': RouteAdapterRegistration(spa_routes),
    'svelte-spa': RouteAdapterRegistration(spa_routes),
    'preact-spa': RouteAdapterRegistration(spa_routes),
    'solid-start': RouteAdapterRegistration(lambda f: file_routes(f, 'src/routes/', {'.tsx', '.jsx'}, 'solid-start')),
    'angular': RouteAdapterRegistration(
        lambda f: [{**r, 'template': angular_template(f, r['template'])} for r in spa_routes(f, 'angular-router')]),
    'qwik': RouteAdapterRegistration(lambda f: file_routes(f, 'src/routes/', {'.tsx', '.mdx', '.md'}, 'qwik-city')),
}


class FrameworkRouteAdapterFactory:
    """Factory over a framework -> RouteAdapterRegistration registry (default ROUTE_ADAPTERS_BY_FRAMEWORK)."""

    def __init__(self, route_adapters_by_framework=None):
        self.route_adapters_by_framework = route_adapters_by_framework or ROUTE_ADAPTERS_BY_FRAMEWORK

    def supports(self, framework):
        """True when a route adapter is registered for `framework`."""
        return framework in self.route_adapters_by_framework

    def create(self, framework):
        """The adapter function (files -> URL rows) for `framework`, or None for an unrecognised stack."""
        registration = self.route_adapters_by_framework.get(framework)
        return registration.adapter if registration else None

    def emits_data_link_instances(self, framework):
        """True when `framework`'s registry entry adds data-driven link instances (RouteAdapterRegistration flag)."""
        registration = self.route_adapters_by_framework.get(framework)
        return bool(registration and registration.emits_data_link_instances)


SPA_FRAMEWORKS = {'react-spa', 'vue-spa', 'svelte-spa', 'preact-spa', 'angular'}
NON_PAGE_KINDS = {'gap', 'not-found'}
WORDPRESS_FRAMEWORKS = {'wordpress-theme', 'wordpress-block-theme'}


def _adapter_name(adapter, framework):
    return getattr(adapter, '__name__', None) if getattr(adapter, '__name__', '<lambda>') != '<lambda>' else framework + '_routes'


def _site_rows(files, framework, adapter_factory):
    """(rows, adapter name) of one framework on one package's files; ([], None) when no adapter is registered."""
    adapter = adapter_factory.create(framework)
    if adapter is None:
        return [], None
    rows = list(adapter(files))
    if framework in SPA_FRAMEWORKS:
        # Router-less SPAs dispatch on location.pathname; nav arrays seed the crawl either way.
        rows += pathname_routes(files)
        rows += nav_literal_routes(files)
    if framework in SPA_FRAMEWORKS or adapter_factory.emits_data_link_instances(framework):
        rows += data_link_instances(files)
    if framework in SPA_FRAMEWORKS:
        if not any(r['kind'] not in NON_PAGE_KINDS and r['adapter'] != 'nav-literal' for r in rows):
            entry = next((p for p in ('index.html', 'public/index.html', 'src/App.tsx', 'src/App.jsx', 'src/App.vue', 'src/App.svelte')
                          if p in files), None)
            if entry:
                rows.insert(0, route_row_record('/', entry, 'spa-single-entry'))
    return rows, _adapter_name(adapter, framework)


def _selected_sites(fingerprint):
    """The sites whose routes enter the URL manifest: with a primary-site selection (B2) only the primary root, plus
    the secondary roots when `--all-sites` is set; without one (hand-built fingerprints) every site."""
    selection = fingerprint.get('primary_site') or {}
    sites = fingerprint.get('sites') or []
    if selection.get('root') is None or not any('role' in site for site in sites):
        return sites
    roles = {'primary', 'secondary'} if selection.get('all_sites') else {'primary'}
    return [site for site in sites if site.get('role') in roles]


def _outranked(framework):
    from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.framework_detection import FRAMEWORKS
    return set((FRAMEWORKS.get(framework) or {}).get('outranks') or ())


def _sites(fingerprint, adapter_factory):
    """[(root, [framework, ...])]: every supported framework above threshold, per selected package root (B2: the
    primary site only, unless --all-sites); the primary always runs. A framework the site's primary `outranks`
    (remix under Hydrogen) is not run twice."""
    primary = fingerprint.get('primary')
    sites = []
    for site in _selected_sites(fingerprint):
        outranked = _outranked(site.get('primary'))
        names = [n for n in (site.get('frameworks') or [site.get('primary')]) if adapter_factory.supports(n) and n not in outranked]
        if names:
            sites.append((site.get('root') or '', names))
    if adapter_factory.supports(primary) and not any(primary in names for _, names in sites):
        sites.insert(0, ('', [primary]))
    # The primary framework's site first so its templates win URL collisions.
    sites.sort(key=lambda item: (primary not in item[1], item[0].count('/') if item[0] else -1, item[0]))
    return sites


def excluded_site_rows(files, fingerprint, adapter_factory):
    """Rows of the excluded roots (embedded admin apps, extensions, packages) relabelled kind `non-site-app`, so the
    URL manifest lists them under notes['excluded'] instead of as pages."""
    rows = []
    for site in fingerprint.get('sites') or []:
        if site.get('role') != 'excluded':
            continue
        root = site.get('root') or ''
        framework = site.get('primary')
        if not root or not adapter_factory.supports(framework):
            continue
        prefix = root + '/'
        sub = {p[len(prefix):]: t for p, t in files.items() if p.startswith(prefix)}
        try:
            site_rows = list(adapter_factory.create(framework)(sub))
        except Exception:  # an excluded app must never break discovery of the real site
            continue
        for item in site_rows:
            rows.append({**item, 'kind': 'non-site-app', 'original_kind': item.get('kind'), 'site_root': root,
                         'excluded_reason': site.get('reason'),
                         'template': prefix + item['template'] if item.get('template') else item.get('template')})
    return rows


def adapter_routes(files, fingerprint, adapter_factory=None):
    """Rows from every detected framework's adapter (per package root in monorepos), de-duplicated.

    adapter_factory (default FrameworkRouteAdapterFactory()) answers which frameworks have an adapter, the adapter
    function and whether it emits data-link instances. Returns (rows, adapter_name). Non-page rows are kept with their kind: `gap` (route the adapter saw but
    could not resolve, e.g. `path: ROUTES[x]`) and `not-found` (catch-all / client-side 404 view)."""
    adapter_factory = adapter_factory or FrameworkRouteAdapterFactory()
    names, rows, wordpress_done = [], [], False
    for root, frameworks in _sites(fingerprint, adapter_factory):
        prefix = root + '/' if root else ''
        sub = {p[len(prefix):]: t for p, t in files.items() if p.startswith(prefix)} if prefix else files
        for framework in frameworks:
            if framework in WORDPRESS_FRAMEWORKS and adapter_factory.create(framework) is wordpress_routes:
                # The theme usually lives outside the Bedrock site root (bind-mounted by compose): discover theme
                # roots repo-wide, once, and keep repo-relative template paths.
                if not wordpress_done:
                    wordpress_done = True
                    site_rows, theme_roots = wordpress_site_routes(files)
                    if site_rows:
                        names += [f'wordpress_routes@{r}' if r else 'wordpress_routes' for r in theme_roots] or ['wordpress_routes']
                    rows += site_rows
                continue
            site_rows, name = _site_rows(sub, framework, adapter_factory)
            if name and site_rows:
                names.append(name if not root else f'{name}@{root}')
            for item in site_rows:
                if prefix:
                    item = {**item, 'template': prefix + item['template'] if item.get('template') else item.get('template'),
                            'site_root': root}
                    if item.get('declared_in'):
                        item['declared_in'] = prefix + item['declared_in']
                    if item.get('layout_files'):
                        item['layout_files'] = [prefix + f for f in item['layout_files']]
                rows.append(item)
    rows += excluded_site_rows(files, fingerprint, adapter_factory)
    seen, unique = set(), []
    for item in rows:
        key = (item['url'], item['template'], item['kind'], item.get('line') if item['kind'] == 'gap' else None)
        if key not in seen:
            seen.add(key)
            unique.append(item)
    if not names:
        primary = fingerprint.get('primary')
        return unique, (_adapter_name(adapter_factory.create(primary), primary) if adapter_factory.supports(primary) else None)
    return unique, '+'.join(dict.fromkeys(names))


class FrameworkRouteAdapters:
    """Tool: framework route adapters (file routes, router configs, front matter, server routes) -> URL rows."""

    name = 'framework_route_adapters'

    def __init__(self, adapter_factory=None):
        """adapter_factory: the FrameworkRouteAdapterFactory every registry read goes through (default: a new one
        over ROUTE_ADAPTERS_BY_FRAMEWORK)."""
        self.adapter_factory = adapter_factory or FrameworkRouteAdapterFactory()

    def routes(self, files, fingerprint):
        """(rows, adapter name) for the repository files, see adapter_routes()."""
        return adapter_routes(files, fingerprint, self.adapter_factory)
