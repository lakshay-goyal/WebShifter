"""Regressions for independent-review export, inventory and discovery failures."""
import concurrent.futures
import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest

HERE = Path(__file__).parent

def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod

def put(root, name, content='safe'):
    p = root / name; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(content); return p

class ReviewedExportTests(unittest.TestCase):
    def test_backup_module_and_design_tokens_are_source_not_private_data(self):
        policy=load('export_policy')
        self.assertIsNone(policy.exclusion_reason('modules/backups/module.json'))
        self.assertIsNone(policy.exclusion_reason('packages/design-tokens/tokens.json'))
        self.assertIsNotNone(policy.exclusion_reason('modules/backups/backups/site.zip'))

    def test_plan_excludes_credentials_backups_unreviewed_roots_and_symlinks(self):
        policy = load('export_policy')
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            for name in ['package.json', 'apps/storefront/app/index.ts', 'apps/mobile/assets/icon.png', '.env.example']:
                put(root, name, '{}' if name.endswith('.json') else 'safe')
            private = ['.npmrc', 'service-account.json', 'credentials.json', 'auth.json', 'private/client.md', 'apps/admin/.env.backup', 'apps/admin/auth.json', 'apps/admin/backup/session.sqlite', 'apps/admin/.env.local.example', 'apps/admin/.npmrc', 'packages/keys.p12']
            for name in private: put(root, name, 'FAKE_REVIEW_CREDENTIAL')
            (root / 'apps/alias.ts').symlink_to(root / 'apps/storefront/app/index.ts')
            plan = policy.export_plan(root, 'shopify')
            paths = set(plan['files'])
            self.assertTrue({'package.json', 'apps/storefront/app/index.ts', 'apps/mobile/assets/icon.png', '.env.example'} <= paths)
            self.assertFalse(paths & set(private)); self.assertNotIn('apps/alias.ts', paths)
            self.assertTrue(plan['excluded'])

    def test_source_secret_content_blocks_export_without_disclosing_it(self):
        policy = load('export_policy')
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            # Build this marker rather than put a real-looking key in agency source.
            secret = 'shpat_' + 'a' * 32
            put(root, 'apps/settings.ts', 'const token = "' + secret + '";')
            plan = policy.export_plan(root, 'shopify')
            self.assertTrue(plan['blocked'])
            self.assertNotIn(secret, json.dumps(plan))

    def test_tree_check_catches_names_and_symlinked_directories(self):
        policy = load('export_policy')
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); put(root, 'apps/credentials.json', '{}'); put(root, 'apps/public/index.ts')
            (root / 'alias').symlink_to(root / 'apps', target_is_directory=True)
            paths = {x['path'] for x in policy.check_tree(root)}
            self.assertIn('apps/credentials.json', paths); self.assertIn('alias', paths)

    @unittest.skipUnless((HERE/'scaffold.py').exists(), 'Shopify only')
    def test_scaffold_manifest_relociates_and_drops_unknown_private_roots(self):
        scaffold = load('scaffold')
        with tempfile.TemporaryDirectory() as d:
            source = Path(d)/'template'; source.mkdir()
            shutil.copytree(HERE, source/'.agents/harness', ignore=shutil.ignore_patterns('__pycache__'))
            put(source, 'package.json', '{"name":"fixture"}')
            put(source, 'apps/view.ts', 'export const view = 1;')
            put(source, 'private/client.md', 'PRIVATE')
            put(source, 'apps/credentials.json', 'PRIVATE')
            out = Path(d)/'client'; scaffold.scaffold(source, out, 'pilot')
            self.assertFalse((out/'private').exists()); self.assertFalse((out/'apps/credentials.json').exists())
            manifest = json.loads((out/'context/template-export.json').read_text())
            self.assertIn('apps/view.ts', manifest['files']); self.assertIn('manifest_sha256', manifest)
            self.assertNotIn('private/client.md', json.dumps(manifest))
            self.assertNotIn('apps/credentials.json', json.dumps(manifest))
            self.assertTrue(load('inventory').check(out)['fresh'])

class InventoryReliabilityTests(unittest.TestCase):
    def test_runtime_assets_and_extensionless_files_change_fingerprint(self):
        inv = load('inventory')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for name in ['Dockerfile', '.dockerignore', 'apps/mobile/assets/icon.png', 'apps/storefront/public/logo.svg', 'packages/widget/component.cjs', 'apps/admin/functions/function.wasm']:
                put(root, name, 'one')
            first=inv.build(root)
            self.assertEqual(len(first['source-index.json']['files']), 6)
            put(root, 'apps/mobile/assets/icon.png', 'two')
            self.assertNotEqual(first['index.json']['source_fingerprint'], inv.build(root)['index.json']['source_fingerprint'])
            # Binary hashes participate; binary bytes never enter lexical extraction.
            (root/'apps/admin/functions/function.wasm').write_bytes(b'\0\xffbinary')
            inv.build(root)

    def test_find_requires_fresh_catalog_and_ranks_exact_symbol(self):
        inv=load('inventory')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            put(root, 'packages/components/src/aaa.tsx', 'export const Container = () => "Hero";')
            put(root, 'packages/components/src/hero.tsx', 'export const Hero = () => null;')
            inv.scan(root)
            result=inv.find(root,'Hero',1)
            self.assertEqual(result[0]['source'], 'packages/components/src/hero.tsx')
            put(root, 'packages/components/src/hero.tsx', 'export const Hero = () => true;')
            with self.assertRaisesRegex(ValueError, 'stale'): inv.find(root,'Hero',1)

    def test_concurrent_scans_and_tampered_catalog_fail_closed(self):
        inv=load('inventory')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); put(root,'packages/components/src/hero.tsx','export const Hero = () => null;')
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(lambda _: inv.scan(root), range(4)))
            self.assertTrue(inv.check(root)['fresh'])
            put(root,'context/knowledge/components.json','{"components": []}')
            with self.assertRaisesRegex(ValueError,'stale'): inv.find(root,'Hero',1)

    def test_runner_discovery_refuses_ancestor_alias_before_any_write(self):
        install=load('install_skills')
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as outside:
            root=Path(d); target=Path(outside)
            put(root,'.agents/skills/ecom-test/SKILL.md','skill'); put(root,'.agents/harness/CONTRACT.md','contract')
            (root/'.claude').symlink_to(target, target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'symlink'): install.install(root,'claude')
            self.assertEqual(list(target.iterdir()),[])

if __name__=='__main__': unittest.main()
