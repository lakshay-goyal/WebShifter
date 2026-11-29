import shutil
from pathlib import Path

import pytest

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.technical_seo_checks.hydrogen_plumbing_fixer import plan_hydrogen_plumbing

CLIENT = Path(__file__).parent / 'fixtures' / 'hydrogen_client'
APP = 'apps/storefront/app'


@pytest.fixture
def client(tmp_path):
    root = tmp_path / 'client'
    shutil.copytree(CLIENT, root)
    return root


def apply(root, changes):
    for change in changes:
        path = root / change['code']['file']
        if change['op'] == 'create_file':
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(change['code']['new_snippet'])
        else:
            text = path.read_text()
            assert text.count(change['code']['old_snippet']) == 1, change['id']
            path.write_text(text.replace(change['code']['old_snippet'], change['code']['new_snippet']))


def test_adds_routes_once_and_is_idempotent(client):
    out = plan_hydrogen_plumbing(client)
    assert all(not validate_change(c) for c in out['changes'])
    files = {c['code']['file'] for c in out['changes'] if c['op'] == 'create_file'}
    assert f'{APP}/lib/seo.ts' in files and f'{APP}/routes/sitemap.tsx' in files
    apply(client, out['changes'])
    routes = (client / APP / 'routes.ts').read_text()
    for line in ('route("sitemap.xml", "routes/sitemap-index.tsx")', 'route("robots.txt", "routes/robots.tsx")',
                 'route("policies/:handle", "routes/policy.tsx")'):
        assert routes.count(line) == 1
    assert routes.index('sitemap.xml') < routes.index('route("*"')
    for route in ('cart', 'search', 'account', 'whatsapp-link', 'email-checkout'):
        text = (client / APP / 'routes' / f'{route}.tsx').read_text()
        assert 'NOINDEX_FOLLOW' in text and text.count('import { NOINDEX_FOLLOW }') == 1
    assert plan_hydrogen_plumbing(client)['changes'] == []


def test_skips_a_route_already_present(client):
    routes = client / APP / 'routes.ts'
    routes.write_text(routes.read_text().replace('  route("*"', '  route("robots.txt", "routes/robots.tsx"),\n  route("*"'))
    (client / APP / 'routes' / 'robots.tsx').write_text('export function loader() {}\n')
    out = plan_hydrogen_plumbing(client)
    [routes_change] = [c for c in out['changes'] if c['code']['file'].endswith('routes.ts')]
    assert 'robots.txt' not in routes_change['code']['new_snippet']
    assert f'{APP}/routes/robots.tsx' not in {c['code']['file'] for c in out['changes']}


def test_reports_canonical_and_product_schema_gaps(client):
    messages = ' '.join(f['message'] for f in plan_hydrogen_plumbing(client)['findings'])
    assert 'canonical' in messages and 'Product JSON-LD' in messages


CLEAN_ROUTES = '''import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("products/:handle", "routes/product.tsx"),
  route("cart", "routes/cart.tsx"),
  route("search", "routes/search.tsx"),
  route("account", "routes/account.tsx"),
  route("account/whatsapp-link", "routes/whatsapp-link.tsx"),
  route("email-automation/checkout", "routes/email-checkout.tsx"),
  route("sitemap[.]xml", "routes/seo/sitemap-xml.tsx"),
  route("sitemap/:kind/:n", "routes/seo/sitemap-page.tsx"),
  route("/robots.txt", "routes/seo/robots-txt.tsx"),
  route("pages/:pageHandle", "routes/cms-page.tsx"),
  route("blogs/:blog", "routes/blog-index.tsx"),
  route("blogs/:blog/:article", "routes/blog-article.tsx"),
  route("policies/:policy", "routes/legal.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
'''
NOINDEX_META = 'import type { Route } from "./+types/x";\nexport const meta = () => getSeoMeta({ robots: { noIndex: true } });\n'


def write(root, rel, text):
    path = root / APP / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def clean_store(root):
    """The plumbing already implemented under other names: no file the templates use exists."""
    write(root, 'routes.ts', CLEAN_ROUTES)
    for rel in ('cart.tsx', 'search.tsx', 'account.tsx', 'whatsapp-link.tsx', 'email-checkout.tsx'):
        write(root, f'routes/{rel}', NOINDEX_META)
    write(root, 'routes/not-found.tsx', 'export const loader = () => { throw new Response("", { status: 404 }); };\n')
    write(root, 'lib/product-query.ts', 'export const PRODUCT_QUERY = `#graphql\n  product(handle: $h) { title seo { title description } }`;\n')
    write(root, 'components/ProductSchema.tsx', "export const schema = (p) => ({ '@context': 'https://schema.org', '@type': 'Product', name: p.title });\n")
    write(root, 'routes/product.tsx', 'import { PRODUCT_QUERY } from "~/lib/product-query";\nimport { schema } from "../components/ProductSchema";\n'
                                      'export const meta = ({ data }) => getSeoMeta({ title: data.seo.title, url: data.url });\n')
    write(root, 'components/ShopSchema.tsx', "export const org = { '@type': 'Organization' };\n")
    root_text = (root / APP / 'root.tsx').read_text()
    write(root, 'root.tsx', 'import { org } from "./components/ShopSchema";\n' + root_text)


def test_clean_store_with_equivalent_plumbing_has_no_findings(client):
    clean_store(client)
    out = plan_hydrogen_plumbing(client)
    assert out['changes'] == [], [c['code']['file'] for c in out['changes']]
    assert out['findings'] == [], [f['message'] for f in out['findings']]


def test_clean_flat_routes_store_has_no_findings(client):
    clean_store(client)
    write(client, 'routes.ts', 'import { flatRoutes } from "@react-router/fs-routes";\nexport default flatRoutes();\n')
    for name in ('[sitemap.xml].tsx', 'sitemap.$type.$page[.xml].tsx', '[robots.txt].tsx', 'pages.$handle.tsx',
                 'blogs.$blogHandle._index.tsx', 'blogs.$blogHandle.$articleHandle.tsx', 'policies.$handle.tsx', '$.tsx'):
        write(client, f'routes/{name}', 'export const loader = () => { throw new Response("", { status: 404 }); };\n')
    write(client, 'routes/products.$handle.tsx', (client / APP / 'routes' / 'product.tsx').read_text())
    out = plan_hydrogen_plumbing(client)
    assert out['changes'] == [] and out['findings'] == [], ([c['code']['file'] for c in out['changes']], out['findings'])


def test_only_the_missing_route_and_its_helper_are_planned(client):
    clean_store(client)
    write(client, 'routes.ts', CLEAN_ROUTES.replace('  route("/robots.txt", "routes/seo/robots-txt.tsx"),\n', ''))
    files = {c['code']['file'].split('/app/')[-1] for c in plan_hydrogen_plumbing(client)['changes']}
    assert files == {'routes/robots.tsx', 'routes.ts'}  # robots template does not import ~/lib/seo
