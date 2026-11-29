"""JSON-LD bound to the template instead of literal values, for CMS-backed clients (spec C4).

On a store the crawled product name, price and image change in the admin; a literal <script type="application/ld+json">
is stale the day a price changes. So on a CMS stack the structured-data check never ships the literal graph:

    bind_graph_to_template(ctx, data, schema_kind) -> TemplateBinding | None
        None               not a CMS stack: the caller keeps the literal graph (static sites: it is the source of truth)
        shopify-hydrogen   product page: create_file <app>/components/seo/ProductJsonLd.tsx (every property an
                           expression over the loader's `product`) + insert_snippet changes in the product route (import,
                           loader `origin`, render next to the existing component tree); a route that already renders
                           application/ld+json (collection's BreadcrumbJsonLd) is already bound: nothing
        wordpress          nothing: modules/seo (and WooCommerce for Product) already output the JSON-LD
        other CMS          nothing yet (no binding); a note says why no literal graph is proposed
"""

from __future__ import annotations

import posixpath
import re
from dataclasses import dataclass, field

from seo_agents.seo_optimization.change_proposals.platform_bindings.client_stack import client_stack, fingerprint_text
from seo_agents.seo_optimization.change_proposals.platform_bindings.hydrogen_site_routes import app_dir
from seo_agents.seo_optimization.change_proposals.platform_bindings.source_edits import (binding_change, create_file_code,
                                                                                       insert_code, read_source)
from seo_agents.seo_optimization.technical_seo_checks import client_source

PRODUCT_COMPONENT = 'components/seo/ProductJsonLd.tsx'
PRODUCT_IMPORT = 'import { ProductJsonLd } from "~/components/seo/ProductJsonLd";'

PRODUCT_JSON_LD_COMPONENT = '''type Money = { amount: string; currencyCode: string };

type ProductJsonLdProduct = {
  title: string;
  handle: string;
  description?: string | null;
  vendor?: string | null;
  featuredImage?: { url: string } | null;
  priceRange?: { minVariantPrice: Money } | null;
  selectedOrFirstAvailableVariant?: { sku?: string | null; availableForSale: boolean; price: Money } | null;
};

// Product structured data bound to the loader's Storefront API product: price, stock and images follow the
// Shopify admin, nothing is copied into the code.
export function ProductJsonLd({ product, origin }: { product: ProductJsonLdProduct; origin: string }) {
  const variant = product.selectedOrFirstAvailableVariant;
  const price = variant?.price ?? product.priceRange?.minVariantPrice;
  const url = `${origin}/products/${product.handle}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.title,
    url,
    ...(product.description ? { description: product.description } : {}),
    ...(product.featuredImage?.url ? { image: product.featuredImage.url } : {}),
    ...(product.vendor ? { brand: { "@type": "Brand", name: product.vendor } } : {}),
    ...(variant?.sku ? { sku: variant.sku } : {}),
    ...(price
      ? {
          offers: {
            "@type": "Offer",
            url,
            price: price.amount,
            priceCurrency: price.currencyCode,
            availability: variant?.availableForSale ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
        }
      : {}),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\\\u003c") }}
    />
  );
}
'''


@dataclass
class TemplateBinding:
    """The code changes that bind the page's JSON-LD to the template, and why there are none when empty."""

    changes: list = field(default_factory=list)
    note: str = ''


def route_file(root, app, path_pattern, default):
    """The route module a routes.ts path maps to, e.g. products/:handle -> <app>/routes/product.tsx."""
    text = read_source(root, f'{app}/routes.ts') or ''
    match = re.search(r'route\(\s*["\']' + path_pattern + r'["\']\s*,\s*["\']([^"\']+)["\']', text)
    return f'{app}/{match.group(1)}' if match else f'{app}/{default}'


LOCAL_IMPORT = re.compile(r'(?:from|import)\s+["\'](~/|\.{1,2}/)([^"\']+)["\']')
MODULE_SUFFIXES = ('.tsx', '.ts', '.jsx', '.js')


def imported_modules(root, app, module):
    """Text of the local modules (~/ and ./) that `module` imports, one level deep."""
    out = []
    for prefix, spec in LOCAL_IMPORT.findall(read_source(root, module) or ''):
        base = f'{app}/{spec}' if prefix == '~/' else posixpath.normpath(posixpath.join(posixpath.dirname(module), prefix + spec))
        base = re.sub(r'\.(tsx?|jsx?)$', '', base)
        for candidate in [base + x for x in MODULE_SUFFIXES] + [f'{base}/index{x}' for x in MODULE_SUFFIXES]:
            text = read_source(root, candidate)
            if text is not None:
                out.append(text)
                break
    return out


def renders_json_ld(root, app, route):
    """The route renders a JSON-LD script itself or through a component it imports (e.g. ProductJsonLd)."""
    return any(text and 'application/ld+json' in text
               for text in [read_source(root, route)] + imported_modules(root, app, route))


def product_route_changes(ctx, root, app):
    route = route_file(root, app, r'products/:\w+', 'routes/product.tsx')
    source = read_source(root, route)
    if source and renders_json_ld(root, app, route):
        return TemplateBinding(note=f'{route} already renders JSON-LD bound to loader data')
    component = f'{app}/{PRODUCT_COMPONENT}'
    rationale = ('Product JSON-LD bound to the loader product (product.title, selectedOrFirstAvailableVariant.price, '
                 'availableForSale, featuredImage.url, vendor as brand): no literal name/price/image in the code.')
    create = binding_change(ctx, 'structured_data', 'head.json_ld', component,
                            create_file_code(root, component, PRODUCT_JSON_LD_COMPONENT), op='create_file',
                            rationale=rationale)
    changes = [create]
    render_line = '<ProductJsonLd product={product} origin={loaderData.origin} />'
    edits = [('head.json_ld.import', PRODUCT_IMPORT,
              insert_code(root, route, r'^import type \{ Route \} from', [PRODUCT_IMPORT], 'before')
              or insert_code(root, route, r'^import ', [PRODUCT_IMPORT], 'before'),
              f'Import ProductJsonLd in {route}.')]
    if not (source and re.search(r'^\s*origin:', source, re.M)):
        origin_line = 'origin: new URL(request.url).origin,'
        edits.append(('head.json_ld.loader_origin', origin_line,
                      insert_code(root, route, r'^\s*product: data\.product,\s*$', [origin_line]),
                      'Return the request origin from the product loader so JSON-LD urls are absolute.'))
    edits.append(('head.json_ld.render', render_line,
                  insert_code(root, route, r'^\s*<ProductViewedTracker product=\{product\} />\s*$', [render_line])
                  or insert_code(root, route, r'^\s*<\w+ product=\{product\} />\s*$', [render_line]),
                  'Render <ProductJsonLd> next to the existing product component tree.'))
    for field_name, line, code, why in edits:
        changes.append(binding_change(ctx, 'structured_data', field_name, route, code, op='insert_snippet', value=line,
                                      rationale=why, depends_on=[create['id']]))
    return TemplateBinding(changes=changes)


def hydrogen_binding(ctx, data, schema_kind):
    root = ctx.get('repo_root')
    app = app_dir(root)
    types = {t for n in data.get('@graph') or [] for t in ([n['@type']] if isinstance(n.get('@type'), str) else n.get('@type') or [])}
    if schema_kind == 'product' and ('Product' in types or str(ctx.get('url') or '').startswith('/products/')):
        return product_route_changes(ctx, root, app)
    return TemplateBinding(note=f'shopify-hydrogen: {schema_kind or "this"} page JSON-LD must come from route code bound '
                                'to loader data (e.g. BreadcrumbJsonLd in routes/collection.tsx); no literal graph proposed')


def wordpress_binding(ctx):
    root = ctx.get('repo_root')
    layout = client_source.wordpress_layout(root) if root else {}
    if 'seo' in layout:
        return TemplateBinding(note=f'wordpress: {layout["seo"]} already outputs the JSON-LD (Product via WooCommerce); '
                                    'no literal graph proposed')
    return TemplateBinding(note='wordpress: no modules/seo found; enable an SEO plugin / WooCommerce structured data '
                                '(no literal graph proposed)')


def bind_graph_to_template(ctx, data, schema_kind=None):
    """TemplateBinding for a CMS stack, None for a static stack (keep the literal graph)."""
    stack = client_stack(ctx)
    if stack is None:
        return None
    if stack == 'shopify-hydrogen':
        return hydrogen_binding(ctx, data, schema_kind)
    if stack == 'wordpress':
        return wordpress_binding(ctx)
    return TemplateBinding(note=f'{fingerprint_text(ctx).strip() or stack}: structured data must be bound in the theme '
                                'templates; no literal graph proposed')
