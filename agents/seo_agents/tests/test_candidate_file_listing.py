"""B1: the snapshot lists candidates from git / .gitignore, applies default excludes and captures the primary site first."""

import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.candidate_file_listing import (
    DEFAULT_EXCLUDES, list_candidate_files, load_exclude_overrides, order_for_capture, workspace_dependency_roots)
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.repository_snapshot import snapshot_repository


def _write(root, relative, text='x'):
    path = Path(root) / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def _layout(root):
    _write(root, '.gitignore', 'wordpress/site/web/wp/\n**/dist/\n')
    _write(root, 'context/big.html', '<html>' + 'x' * 5000)
    _write(root, 'context/data/products.json', '[]')
    _write(root, 'wordpress/site/web/wp/wp-load.php', '<?php')
    _write(root, 'wordpress/themes/t/style.css', '/* Theme Name: T */')
    _write(root, 'apps/storefront/dist/client/index.js', 'built')
    _write(root, 'apps/storefront/app/root.tsx', 'export default function Root() {}')
    _write(root, 'src/context/ThemeContext.tsx', 'export const C = 1')


class CandidateListingTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root, True)
        _layout(self.root)

    def _rules(self, include=()):
        return load_exclude_overrides(self.root, (), include)

    def _kept(self, paths, rules):
        return {p for p in paths if not rules.excluding_ancestor(p)}

    @unittest.skipIf(shutil.which('git') is None, 'git not installed')
    def test_git_and_pathspec_listings_agree(self):
        fallback, method = list_candidate_files(self.root)
        self.assertEqual(method, 'pathspec')
        subprocess.run(['git', 'init', '-q', str(self.root)], check=True)
        listed, method = list_candidate_files(self.root)
        self.assertEqual(method, 'git')
        self.assertEqual(set(listed), set(fallback))
        self.assertNotIn('wordpress/site/web/wp/wp-load.php', listed)
        self.assertNotIn('apps/storefront/dist/client/index.js', listed)
        kept = self._kept(listed, self._rules())
        self.assertNotIn('context/big.html', kept)
        self.assertIn('wordpress/themes/t/style.css', kept)
        self.assertIn('src/context/ThemeContext.tsx', kept)   # only the root context/ is the harness folder

    def test_include_reopens_one_folder_of_a_default_exclude(self):
        listed, _ = list_candidate_files(self.root)
        kept = self._kept(listed, self._rules(include=('context/data/',)))
        self.assertIn('context/data/products.json', kept)
        self.assertNotIn('context/big.html', kept)
        self.assertIn('context/big.html', self._kept(listed, self._rules(include=('context/',))))

    def test_order_puts_primary_site_and_workspace_packages_first(self):
        paths = ['apps/admin/app/x.tsx', 'packages/components/src/Card.tsx', 'apps/storefront/app/root.tsx', 'README.md',
                 'packages/ai/index.ts']
        ordered = order_for_capture(paths, 'apps/storefront', ['packages/components'])
        self.assertEqual(ordered[:2], ['apps/storefront/app/root.tsx', 'packages/components/src/Card.tsx'])
        self.assertLess(ordered.index('packages/components/src/Card.tsx'), ordered.index('apps/admin/app/x.tsx'))

    def test_workspace_dependency_roots(self):
        files = {'apps/storefront/package.json': json.dumps({'dependencies': {'@agency/components': 'workspace:*', 'react': '19'}}),
                 'packages/components/package.json': json.dumps({'name': '@agency/components'}),
                 'packages/ai/package.json': json.dumps({'name': '@agency/ai'})}
        self.assertEqual(workspace_dependency_roots(files, 'apps/storefront'), ['packages/components'])

    def test_snapshot_rows_and_coverage(self):
        snapshot = snapshot_repository(self.root)
        rows = {r['path']: r for r in snapshot['inventory']}
        self.assertEqual(rows['context']['kind'], 'subtree')
        self.assertEqual(rows['context']['reason'], 'default-exclude:context/')
        self.assertNotIn('context/big.html', snapshot['files'])
        self.assertNotIn('wordpress/site/web/wp/wp-load.php', rows)
        coverage = snapshot['coverage']
        self.assertEqual(coverage['listing_method'], 'pathspec')
        self.assertIn('context/', coverage['excluded_by_default'])
        self.assertIn('/context/', DEFAULT_EXCLUDES)

    def test_agent_output_dir_matched_by_relative_path(self):
        _write(self.root, 'context/seo/run.json', '{}')
        snapshot = snapshot_repository(self.root, include=('context/',))
        rows = {r['path']: r for r in snapshot['inventory']}
        self.assertEqual(rows['context/seo']['reason'], 'agent-output')
        self.assertIn('src/context/ThemeContext.tsx', snapshot['files'])

    def test_no_gitignore_and_extra_exclude(self):
        snapshot = snapshot_repository(self.root, use_gitignore=False, extra_excludes=('wordpress/themes/',))
        self.assertNotIn('wordpress/themes/t/style.css', snapshot['files'])
        # .gitignore off: only the built-in dist/ rule keeps build output out
        self.assertNotIn('apps/storefront/dist/client/index.js', snapshot['files'])


if __name__ == '__main__':
    unittest.main()
