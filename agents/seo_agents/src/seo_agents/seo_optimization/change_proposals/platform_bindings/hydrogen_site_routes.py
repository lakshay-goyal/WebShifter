"""Dynamic /sitemap.xml and /robots.txt for a Shopify Hydrogen (React Router 7) storefront.

The installed Hydrogen (2026.10) has no getSitemap / getSitemapIndex helpers, so the sitemap is read from the
Storefront API `sitemap(type:)` field (resources(page:) { items { handle updatedAt } hasNextPage }) on every request:
products and collections appear and disappear in the Shopify admin, a static public/sitemap.xml would go stale.

hydrogen_site_route_changes(root, base, want_sitemap, want_robots) -> code changes:
    create_file <app>/lib/sitemap.ts        sitemapXml(client, origin): one urlset from the Storefront API
    create_file <app>/routes/sitemap.tsx    loader -> application/xml
    create_file <app>/routes/robots.tsx     loader -> text/plain with Disallow lines for non-indexable routes + Sitemap:
    insert_snippet <app>/routes.ts          route("sitemap.xml" ...) / route("robots.txt" ...) before the `*` catch-all
Preview routes (design-system, sections, design-preview), cart, account and checkout routes are never listed.
"""

from __future__ import annotations

import re

from seo_agents.seo_optimization.change_proposals.platform_bindings.source_edits import (binding_change, create_file_code,
                                                                                       insert_code, read_source)
from seo_agents.seo_optimization.technical_seo_checks import client_source

DEFAULT_APP_DIR = 'app'
SITEMAP_TYPES = (('PRODUCT', 'products'), ('COLLECTION', 'collections'))
NON_INDEXABLE_ROUTE_PREFIXES = ('cart', 'account', 'checkout', 'email-automation', 'search', 'design-system', 'sections',
                                'design-preview')
MAX_SITEMAP_PAGES = 20


def app_dir(root):
    """Client-relative Hydrogen app dir (e.g. 'apps/storefront/app'); 'app' without a readable checkout."""
    return (client_source.hydrogen_app_dir(root) if root else None) or DEFAULT_APP_DIR


def route_paths(routes_text):
    """The `route("<path>", ...)` paths declared in routes.ts."""
    return re.findall(r'route\(\s*["\']([^"\']*)["\']', routes_text or '')


def storefront_client_expr(root, app):
    """How a loader reaches the Storefront client: the app's own context key when lib/storefront.ts exports one."""
    if 'storefrontClientContext' in (read_source(root, f'{app}/lib/storefront.ts') or ''):
        return 'context.get(storefrontClientContext)', 'import { storefrontClientContext } from "~/lib/storefront";\n'
    return '{ graphql: (query, options) => context.storefront.query(query, options) }', ''


def sitemap_lib_body():
    types = ', '.join(f'{kind}: "{prefix}"' for kind, prefix in SITEMAP_TYPES)
    return f'''import {{ gql }} from "@shopify/hydrogen";

// Built on every request from the Storefront API `sitemap` field: products and collections added or removed in the
// Shopify admin show up without a deploy.
const SITEMAP_QUERY = gql(`
  query Sitemap($type: SitemapType!, $page: Int!) {{
    sitemap(type: $type) {{
      resources(page: $page) {{
        hasNextPage
        items {{ handle updatedAt }}
      }}
    }}
  }}
`);

const PATHS = {{ {types} }} as const;
const MAX_PAGES = {MAX_SITEMAP_PAGES};

type SitemapItem = {{ handle: string; updatedAt: string }};
type SitemapData = {{ sitemap?: {{ resources?: {{ hasNextPage: boolean; items: SitemapItem[] }} | null }} | null }};
type GraphqlClient = {{
  graphql: (query: typeof SITEMAP_QUERY, options: {{ variables: {{ type: string; page: number }} }}) => Promise<unknown>;
}};

function escapeXml(value: string) {{
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}}

export async function sitemapXml(client: GraphqlClient, origin: string) {{
  const rows: string[] = [`<url><loc>${{escapeXml(origin)}}/</loc></url>`];
  for (const [type, prefix] of Object.entries(PATHS)) {{
    for (let page = 1; page <= MAX_PAGES; page += 1) {{
      const result = (await client.graphql(SITEMAP_QUERY, {{ variables: {{ type, page }} }})) as SitemapData & {{ data?: SitemapData }};
      const resources = (result.data ?? result).sitemap?.resources;
      for (const item of resources?.items ?? []) {{
        rows.push(
          `<url><loc>${{escapeXml(`${{origin}}/${{prefix}}/${{item.handle}}`)}}</loc><lastmod>${{item.updatedAt}}</lastmod></url>`,
        );
      }}
      if (!resources?.hasNextPage) break;
    }}
  }}
  return `<?xml version="1.0" encoding="UTF-8"?>\\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${{rows.join("")}}</urlset>\\n`;
}}
'''


def sitemap_route_body(client_expr, client_import):
    return f'''{client_import}import {{ sitemapXml }} from "~/lib/sitemap";
import type {{ Route }} from "./+types/sitemap";

export async function loader({{ context, request }}: Route.LoaderArgs) {{
  const xml = await sitemapXml({client_expr}, new URL(request.url).origin);
  return new Response(xml, {{
    headers: {{ "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" }},
  }});
}}
'''


def robots_route_body(disallow):
    rules = ''.join(f'    "Disallow: /{path}",\n' for path in disallow)
    return f'''import type {{ Route }} from "./+types/robots";

export function loader({{ request }}: Route.LoaderArgs) {{
  const origin = new URL(request.url).origin;
  const body = [
    "User-agent: *",
{rules}    "",
    `Sitemap: ${{origin}}/sitemap.xml`,
    "",
  ].join("\\n");
  return new Response(body, {{
    headers: {{ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }},
  }});
}}
'''


def disallowed_routes(paths):
    """Top-level paths of declared routes that must not be crawled (cart, account, checkout, preview routes)."""
    tops = []
    for path in paths:
        top = path.strip('/').split('/')[0]
        if top in NON_INDEXABLE_ROUTE_PREFIXES and top not in tops:
            tops.append(top)
    return tops or ['cart', 'account']


def routes_registration(root, app, entries):
    """insert_snippet into routes.ts: the new route() lines before the `*` catch-all (else before the closing `]`)."""
    rel = f'{app}/routes.ts'
    lines = [f'route("{path}", "routes/{file}"),' for path, file in entries]
    return (insert_code(root, rel, r'^\s*route\(\s*["\']\*["\']', lines, placement='before')
            or insert_code(root, rel, r'^\]\s*(satisfies|as)\b', lines, placement='before', indent='  ')), rel


def hydrogen_site_route_changes(root, want_sitemap, want_robots, *, note=''):
    """The code changes that serve /sitemap.xml and /robots.txt from Hydrogen routes (only those not declared yet)."""
    app = app_dir(root)
    declared = route_paths(read_source(root, f'{app}/routes.ts'))
    want_sitemap = want_sitemap and 'sitemap.xml' not in declared
    want_robots = want_robots and 'robots.txt' not in declared
    changes, entries = [], []
    if want_sitemap:
        client_expr, client_import = storefront_client_expr(root, app)
        lib = f'{app}/lib/sitemap.ts'
        route = f'{app}/routes/sitemap.tsx'
        changes.append(binding_change(None, 'site', 'site.sitemap_xml', lib, create_file_code(root, lib, sitemap_lib_body()),
                                      op='create_file', change_id_='chg_sitemap_lib', scope='platform',
                                      rationale='Dynamic sitemap built from the Storefront API `sitemap` field (products, '
                                                'collections, with lastmod) instead of a static file that goes stale.' + note))
        changes.append(binding_change(None, 'site', 'site.sitemap_xml', route,
                                      create_file_code(root, route, sitemap_route_body(client_expr, client_import)),
                                      op='create_file', change_id_='chg_sitemap_route', scope='platform',
                                      rationale='/sitemap.xml route: serves sitemapXml() as application/xml.'))
        entries.append(('sitemap.xml', 'sitemap.tsx'))
    if want_robots:
        route = f'{app}/routes/robots.tsx'
        changes.append(binding_change(None, 'site', 'site.robots_txt', route,
                                      create_file_code(root, route, robots_route_body(disallowed_routes(declared))),
                                      op='create_file', change_id_='chg_robots_route', scope='platform',
                                      rationale='/robots.txt route: keeps cart, account and preview routes out of the '
                                                'crawl and points to the dynamic sitemap on the request origin.'))
        entries.append(('robots.txt', 'robots.tsx'))
    if entries:
        code, rel = routes_registration(root, app, entries)
        changes.append(binding_change(None, 'site', 'site.routes', rel, code, op='insert_snippet',
                                      change_id_='chg_site_routes', scope='platform',
                                      depends_on=[c['id'] for c in changes],
                                      rationale='Register ' + ' and '.join(f'/{p}' for p, _ in entries)
                                                + ' before the catch-all route in routes.ts.'))
    return changes
