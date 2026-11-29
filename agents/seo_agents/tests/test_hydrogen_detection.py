"""B3: Hydrogen outranks remix; it builds to dist/client and is served by its own preview script."""

import json
import unittest

from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.preview_server import preview_command
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.framework_detection import detect_frameworks
from seo_agents.codebase_exploration.source_code_analysis.source_parsing.element_index.page_composition import layout_chain
from test_primary_site_selection import shopify_files, snapshot_of


class HydrogenDetectionTests(unittest.TestCase):
    def test_hydrogen_monorepo(self):
        fingerprint = detect_frameworks(snapshot_of(shopify_files()))
        self.assertEqual(fingerprint['primary'], 'shopify-hydrogen')
        self.assertEqual(fingerprint['router'], 'config')
        self.assertEqual(fingerprint['build']['output_dirs'], ['apps/storefront/dist/client'])
        self.assertEqual(fingerprint['build']['command'], ['npm', 'run', 'build'])
        self.assertEqual(fingerprint['build']['preview_script'], 'preview')

    def test_hydrogen_without_build_script_falls_back_to_cli(self):
        files = {'package.json': json.dumps({'dependencies': {'@shopify/hydrogen': '2026.1.0', '@react-router/dev': '7'}}),
                 'react-router.config.ts': 'export default {}', 'app/routes/_index.tsx': 'export default () => null'}
        fingerprint = detect_frameworks(snapshot_of(files))
        self.assertEqual(fingerprint['primary'], 'shopify-hydrogen')
        self.assertEqual(fingerprint['router'], 'flat-routes')
        self.assertEqual(fingerprint['build']['command'], ['npx', 'shopify', 'hydrogen', 'build'])

    def test_plain_remix_is_still_remix(self):
        files = {'package.json': json.dumps({'dependencies': {'@remix-run/react': '2', '@remix-run/node': '2'},
                                             'scripts': {'build': 'remix build'}}),
                 'remix.config.js': 'module.exports = {}', 'app/routes/_index.tsx': 'export default () => null'}
        self.assertEqual(detect_frameworks(snapshot_of(files))['primary'], 'remix')

    def test_preview_commands(self):
        command, _ = preview_command('bun', 'preview', 'react-router build && vite preview', 4100)
        self.assertIn('--port', command)
        self.assertEqual(command[command.index('--port') + 1], '4100')
        command, _ = preview_command('npm', 'preview', 'shopify hydrogen preview', 4200)
        self.assertEqual(command[-2:], ['--port', '4200'])

    def test_layout_chain_finds_the_site_root_shell(self):
        files = {'apps/storefront/app/root.tsx': '', 'apps/storefront/app/routes/home.tsx': ''}
        chain = layout_chain('apps/storefront/app/routes/home.tsx', files, {'primary': 'shopify-hydrogen'})
        self.assertIn('apps/storefront/app/root.tsx', chain)


if __name__ == '__main__':
    unittest.main()
