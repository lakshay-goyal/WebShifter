"""Next.js app/pages router discovery (ported from the removed legacy offline-extractor test_inventory.py fixture)."""

import json
import unittest

from seo_agents.codebase_exploration.source_code_analysis.route_discovery.framework_route_adapters.file_system_router_adapters import next_routes


class NextAppRouterRoutesTests(unittest.TestCase):
    def test_routes_root_groups_dynamic_and_api(self):
        files = {'package.json': json.dumps({'dependencies': {'next': '14.2.0'}}),
                 'app/page.tsx': '<h1>Home</h1>', 'app/about/page.tsx': '<h1>About</h1>',
                 'app/blog/[slug]/page.tsx': '<h1>{post.title}</h1>', 'src/app/(shop)/store/page.tsx': '<h1>Store</h1>',
                 'pages/api/test.ts': 'export default function api() {}', 'pages/_document.tsx': '<html />'}
        urls = {row['url'] for row in next_routes(files) if row.get('kind', 'page') == 'page'}
        self.assertTrue({'/', '/about', '/store', '/blog/[slug]'} <= urls)
        self.assertNotIn('/api/test', urls)
        self.assertNotIn('/_document', urls)
        self.assertFalse(any('(shop)' in url for url in urls))


if __name__ == '__main__':
    unittest.main()
