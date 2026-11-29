"""B2: one primary site per monorepo; admin apps, extensions and packages are excluded, not merged into the URL space."""

import json
import unittest

from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.framework_detection import detect_frameworks, detect_sites
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.primary_site_selection import select_primary_site
from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.framework_route_adapter_factory import adapter_routes

BOOTSTRAP = json.dumps({'selected_surfaces': ['apps/storefront (responsive web)', 'apps/admin (embedded app)'],
                        'unselected_shells': ['apps/admin/extensions/* (none activated)']})


def shopify_files(bootstrap=True):
    files = {
        'package.json': json.dumps({'workspaces': ['apps/*', 'packages/*'], 'scripts': {'build': 'turbo run build'}}),
        'apps/storefront/package.json': json.dumps({'dependencies': {'@shopify/hydrogen': '2026.10.2', 'react-router': '7.15.1'},
                                                    'devDependencies': {'@react-router/dev': '7.15.1'},
                                                    'scripts': {'build': 'react-router build', 'preview': 'react-router build && vite preview'}}),
        'apps/storefront/react-router.config.ts': 'export default { buildDirectory: "dist" }',
        'apps/storefront/server.ts': 'export default { fetch() {} }',
        'apps/storefront/app/routes.ts': 'export default [index("routes/home.tsx"), route("cart", "routes/cart.tsx")]',
        'apps/storefront/app/routes/home.tsx': 'export default function Home() { return <h1>Home</h1> }',
        'apps/storefront/app/routes/cart.tsx': 'export default function Cart() { return <h1>Cart</h1> }',
        'apps/admin/package.json': json.dumps({'dependencies': {'@shopify/shopify-app-react-router': '1', '@react-router/dev': '7'}}),
        'apps/admin/shopify.app.toml': 'name = "admin"',
        'apps/admin/react-router.config.ts': 'export default {}',
        'apps/admin/app/routes/_index/route.tsx': 'export default function Index() { return <h1>Admin</h1> }',
        'apps/admin/app/routes/webhooks.app.uninstalled.tsx': 'export const action = () => null',
        'apps/admin/extensions/account-tools/package.json': json.dumps({'dependencies': {'preact': '10'}}),
        'apps/admin/extensions/account-tools/src/index.tsx': 'export default 1',
    }
    if bootstrap:
        files['context/bootstrap.json'] = BOOTSTRAP
    return files


def wordpress_files():
    return {
        'agency.config.json': json.dumps({'site': {'frontPage': 'Home', 'permalinkStructure': '/%postname%/'}}),
        'wordpress/site/composer.json': json.dumps({'require': {'roots/wordpress': '^6.8'}}),
        'wordpress/site/web/wp-config.php': '<?php',
        'wordpress/themes/agency-block-theme/style.css': '/*\nTheme Name: Agency Block Theme\n*/',
        'wordpress/themes/agency-block-theme/theme.json': '{"version": 3}',
        'wordpress/themes/agency-block-theme/templates/front-page.html': '<!-- wp:template-part {"slug":"header"} /-->',
        'wordpress/themes/agency-block-theme/templates/page.html': '<!-- wp:post-content /-->',
    }


def snapshot_of(files, **scope):
    return {'files': files, 'inventory': [{'path': p, 'kind': 'file'} for p in files], 'assets': {}, 'scope': scope}


class PrimarySiteSelectionTests(unittest.TestCase):
    def test_shopify_monorepo_picks_storefront(self):
        files = shopify_files()
        selection = select_primary_site(files, sorted(files), detect_sites(files, sorted(files)))
        self.assertEqual(selection['root'], 'apps/storefront')
        self.assertEqual(selection['reason'], 'context/bootstrap.json selected_surfaces')
        reasons = {e['root']: e['reason'] for e in selection['excluded']}
        self.assertEqual(reasons['apps/admin'], 'embedded-admin-app')
        self.assertEqual(reasons['apps/admin/extensions/account-tools'], 'extension-or-package')

    def test_score_alone_still_picks_storefront(self):
        files = shopify_files(bootstrap=False)
        selection = select_primary_site(files, sorted(files), detect_sites(files, sorted(files)))
        self.assertEqual((selection['root'], selection['reason']), ('apps/storefront', 'score'))

    def test_site_root_flag_overrides(self):
        files = shopify_files()
        selection = select_primary_site(files, sorted(files), detect_sites(files, sorted(files)), site_root='apps/admin/')
        self.assertEqual((selection['root'], selection['reason']), ('apps/admin', 'flag --site-root'))
        self.assertNotIn('apps/admin', {e['root'] for e in selection['excluded']})

    def test_wordpress_theme_is_primary_and_bedrock_is_runtime_root(self):
        files = wordpress_files()
        selection = select_primary_site(files, sorted(files), detect_sites(files, sorted(files)))
        self.assertEqual(selection['root'], 'wordpress/themes/agency-block-theme')
        self.assertEqual(selection['runtime_root'], 'wordpress/site')

    def test_fingerprint_is_rooted_on_the_primary_site(self):
        fingerprint = detect_frameworks(snapshot_of(shopify_files()))
        self.assertEqual(fingerprint['primary_site']['root'], 'apps/storefront')
        self.assertEqual(fingerprint['package_json'], 'apps/storefront/package.json')
        roles = {s['root']: s['role'] for s in fingerprint['sites']}
        self.assertEqual(roles['apps/storefront'], 'primary')
        self.assertEqual(roles['apps/admin'], 'excluded')

    def test_only_primary_routes_become_pages_admin_rows_are_non_site_app(self):
        files = shopify_files()
        rows, _ = adapter_routes(files, detect_frameworks(snapshot_of(files)))
        pages = [r for r in rows if r['kind'] == 'page']
        self.assertTrue(pages)
        self.assertFalse([r for r in pages if (r.get('template') or '').startswith('apps/admin/')])
        excluded = [r for r in rows if r['kind'] == 'non-site-app']
        self.assertTrue(any(r['url'].startswith('/webhooks/') for r in excluded))

    def test_all_sites_keeps_secondary_roots(self):
        files = shopify_files()
        files['apps/marketing/package.json'] = json.dumps({'dependencies': {'astro': '5'}})
        files['apps/marketing/astro.config.mjs'] = 'export default {}'
        files['apps/marketing/src/pages/about.astro'] = '<h1>About</h1>'
        only, _ = adapter_routes(files, detect_frameworks(snapshot_of(files)))
        both, _ = adapter_routes(files, detect_frameworks(snapshot_of(files, all_sites=True)))
        self.assertFalse(any(r.get('site_root') == 'apps/marketing' for r in only))
        self.assertTrue(any(r.get('site_root') == 'apps/marketing' and r['kind'] == 'page' for r in both))


if __name__ == '__main__':
    unittest.main()
