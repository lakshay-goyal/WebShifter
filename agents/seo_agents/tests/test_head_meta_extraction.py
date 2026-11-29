"""B7: React Router meta() templates, Hydrogen getSeoMeta slots, ErrorBoundary output kept off pages."""

from types import SimpleNamespace

from seo_agents.codebase_exploration.site_model.source_lens.meta_expression_evaluator import evaluate_meta_expression
from seo_agents.codebase_exploration.site_model.source_lens.source_lens import extract_source_lens
from seo_agents.codebase_exploration.site_model.value_attribution.served_value_attributor import _template_matches
from seo_agents.codebase_exploration.source_code_analysis.source_parsing.element_index.element_index_builder import build_element_index

SHOP = '''export function getShopNameFromRootMatch(rootMatch) {
  return rootMatch?.loaderData?.shopInfo?.name ?? "Shop";
}

/** Formats a document title as `<page> · <shop name>`. */
export function formatPageTitle(page: string, shopName: string): string {
  return `${page} · ${shopName}`;
}
'''
PRODUCT = '''import { formatPageTitle, getShopNameFromRootMatch } from "./storefront-shop";

export function meta({ matches }) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Product", shopName) },
    { name: "description", content: `Shop the ${shopName} product detail page.` },
  ];
}

export default function Product() {
  return <main><h1>Product</h1></main>;
}
'''
SEO_ROUTE = '''import { getSeoMeta } from "@shopify/hydrogen";

export const meta = ({ data, matches }) => {
  const root = matches[0].data;
  return getSeoMeta(root.seo, { titleTemplate: "%s | Heeman" }, data.seo);
};

export default function Collection() {
  return <main><h1>Collection</h1></main>;
}
'''
ROOT = '''export function Layout({ children }) {
  return <html><head></head><body>{children}</body></html>;
}

export default function App() {
  return <div className="app"></div>;
}

export function ErrorBoundary() {
  const message = "Oops!";
  return <main><h1>{message}</h1><h1>Oops!</h1></main>;
}
'''


def lens(files, primary, pages):
    snapshot = {'files': files, 'assets': {}}
    out, _ = extract_source_lens(snapshot, build_element_index(snapshot), {'primary': primary}, pages)
    return out


def test_meta_function_title_becomes_source_template():
    files = {'app/routes/storefront-shop.ts': SHOP, 'app/routes/product.tsx': PRODUCT}
    head = lens(files, 'remix', [{'id': 'p', 'url': '/products/:handle', 'template': 'app/routes/product.tsx', 'kind': 'page'}])['p']['head']
    title = head['title']
    assert title['value'] == 'Product · {shop.name}'
    assert title['method'] == 'source-template'
    assert title['edit']['depends_on'] == ['root-loader']
    assert title['edit']['file'] == 'app/routes/product.tsx'
    assert head['description']['value'] == 'Shop the {shop.name} product detail page.'


def test_evaluator_inlines_imports_and_concatenation_but_not_unknown_calls():
    ctx = SimpleNamespace(files={'lib/shop.ts': SHOP, 'routes/a.ts': 'import { formatPageTitle } from "../lib/shop";\nconst brand = "Acme";\n'},
                          imports={'routes/a.ts': {'formatPageTitle': '../lib/shop'}})
    result = evaluate_meta_expression('formatPageTitle("About", brand) + "!"', 'routes/a.ts', ctx)
    assert result['template'] == 'About · Acme!' and result['depends_on'] == []
    assert evaluate_meta_expression('unknownHelper(data)', 'routes/a.ts', ctx)['template'] is None
    slot = evaluate_meta_expression('data.product.title', 'routes/a.ts', ctx)
    assert slot['template'] == '{product.title}' and slot['depends_on'] == ['route-loader']


def test_hydrogen_get_seo_meta_inputs_become_loader_slots():
    files = {'app/routes/collection.tsx': SEO_ROUTE}
    head = lens(files, 'shopify-hydrogen', [{'id': 'c', 'url': '/collections/:handle', 'template': 'app/routes/collection.tsx', 'kind': 'page'}])['c']['head']
    description = head['description']
    assert description['value'] == '{seo.description}'
    assert description['method'] == 'source-template'
    assert description['edit']['depends_on'] == ['route-loader:seo']
    assert head['title']['value'] == '{seo.title} | Heeman'


def test_error_boundary_headings_only_on_not_found_page():
    files = {'app/root.tsx': ROOT, 'app/routes/home.tsx': 'export default function Home() { return <main><h1>Welcome</h1></main>; }\n',
             'app/routes/catchall.tsx': 'export default function NotFound() { return <main><p>Missing</p></main>; }\n'}
    out = lens(files, 'remix', [{'id': 'h', 'url': '/', 'template': 'app/routes/home.tsx', 'kind': 'page'},
                                {'id': 'n', 'url': '/404', 'template': 'app/routes/catchall.tsx', 'kind': 'not-found'}])
    home_headings = [h.get('text') for h in out['h']['headings']]
    assert 'Oops!' not in str(home_headings) and 'Welcome' in str(home_headings)
    assert 'Oops!' in str(out['n']['headings'])


def test_rendered_value_matches_source_template():
    assert _template_matches('Product · {shop.name}', 'Product · Heeman')
    assert not _template_matches('Product · {shop.name}', 'Home · Heeman')
