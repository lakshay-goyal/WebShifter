"""Exercise the three-argument wrapper against both real local boilerplates.

Creates disposable projects only. WordPress lockfile resolution can use the registry.
Run: python3 tests/test_create_client.py from the boilerplate directory.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


SCRIPT = Path(os.environ.get('AGENCY_CREATE_CLIENT_SCRIPT', str(Path(__file__).resolve().parents[2] / 'docs' / 'create-client.sh')))
BOILERPLATES = Path(__file__).resolve().parents[1]


class ClientScriptTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix='agency-create-client-test-')
        cls.clients = Path(cls.temporary.name) / 'client projects'
        cls.environment = {**os.environ, 'AGENCY_CLIENTS_DIR_OVERRIDE': str(cls.clients)}

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def run_script(self, *args, environment=None):
        return subprocess.run(['bash', str(SCRIPT), *args], cwd=self.temporary.name,
                              env=environment or self.environment, capture_output=True,
                              text=True, timeout=180)

    def test_help_and_exactly_three_arguments(self):
        result = self.run_script('--help')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('<shopify|wordpress>', result.stdout)
        for args in [[], ['shopify'], ['shopify', 'Client'],
                     ['shopify', 'Client', 'one-time', 'extra']]:
            result = self.run_script(*args)
            self.assertEqual(result.returncode, 2, result.stderr)

    def test_invalid_platform_tier_and_names_are_rejected(self):
        for platform, name in [('other', 'Client'), ('shopify', '../escape'),
                               ('shopify', '   '), ('shopify', 'Bad\nName'),
                               ('wordpress', '/absolute/path')]:
            result = self.run_script(platform, name, 'one-time')
            self.assertNotEqual(result.returncode, 0, result.stdout)
        for tier in ['extra', 'premiumm', 'basic']:
            result = self.run_script('shopify', 'Client', tier)
            self.assertNotEqual(result.returncode, 0, result.stdout)

    def test_existing_destination_is_preserved(self):
        dest = self.clients / 'existing-shopify'
        dest.mkdir(parents=True)
        (dest / 'keep.txt').write_text('existing client data')
        result = self.run_script('shopify', 'Existing', 'one-time')
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertIn('refusing to overwrite', result.stderr)
        self.assertEqual((dest / 'keep.txt').read_text(), 'existing client data')
        self.assertEqual(sorted(p.name for p in dest.iterdir()), ['keep.txt'])

    def test_failed_final_commit_does_not_report_ready(self):
        hooks = Path(self.temporary.name) / 'reject-final-commit-hooks'
        hooks.mkdir()
        hook = hooks / 'pre-commit'
        hook.write_text('#!/usr/bin/env bash\n'
                        'if ! git diff --cached --quiet -- context/intake/guidelines.md; then\n'
                        '  printf "Rejecting final setup commit for regression test\\n" >&2\n'
                        '  exit 1\n'
                        'fi\n')
        hook.chmod(0o755)
        environment = {**self.environment, 'GIT_CONFIG_COUNT': '1',
                       'GIT_CONFIG_KEY_0': 'core.hooksPath', 'GIT_CONFIG_VALUE_0': str(hooks)}
        result = self.run_script('shopify', 'Rejected setup', 'one-time', environment=environment)
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertNotIn('Client ready:', result.stdout)
        self.assertIn('Partial project retained', result.stderr)
        self.assertTrue((self.clients / 'rejected-setup-shopify/context/intake/guidelines.md').is_file())

    def test_template_destination_is_rejected(self):
        environment = {**self.environment, 'AGENCY_CLIENTS_DIR_OVERRIDE': str(BOILERPLATES / 'shopify-boilerplate')}
        result = self.run_script('shopify', 'Do not create', 'one-time', environment=environment)
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertIn('outside both templates', result.stderr)

    def assert_project(self, platform, tier, name="O'Brien & Sons", slug='o-brien-sons'):
        # Identical display names must create separate platform-specific projects.
        client_id = slug + '-' + platform
        template = BOILERPLATES / (platform + '-boilerplate')
        source_config = template / ('agency.config.json' if platform == 'wordpress' else 'package.json')
        before = hashlib.sha256(source_config.read_bytes()).hexdigest()
        result = self.run_script(platform.upper(), name, tier)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        root = self.clients / client_id
        self.assertTrue((root / '.git').is_dir())
        self.assertTrue((root / 'package.json').is_file())
        project = json.loads((root / 'context/project.json').read_text())
        self.assertEqual(project['client_id'], client_id)
        self.assertEqual(project['display_name'], name)
        self.assertEqual(project['platform'], platform)
        self.assertEqual(project['tier'], tier)
        plugin_ids = [p['id'] for p in project['plugins']]
        self.assertTrue(plugin_ids)
        plugins_md = (root / 'context/plugins.md').read_text()
        self.assertIn(tier, plugins_md)
        self.assertTrue(all(p['name'] in plugins_md for p in project['plugins']))
        guidelines = (root / 'context/intake/guidelines.md').read_text()
        self.assertIn('- Client/project ID: ' + client_id, guidelines)
        self.assertIn('context/intake/onboarding.md', guidelines)
        self.assertIn('Unknown', guidelines)
        self.assertIn(name, (root / 'context/intake/onboarding.md').read_text())
        for relative in ['assets/brand/logos', 'assets/brand/fonts', 'assets/brand/images',
                         'assets/brand/videos', 'assets/moodboard/references', 'assets/moodboard/wireframes',
                         'data/product-template/images', 'data/product-template/mockups']:
            self.assertTrue((root / 'context' / relative).is_dir(), relative)
        draft = json.loads((root / 'context/data/product-template/metadata.json').read_text())
        self.assertIn('REPLACE', draft['variants'][0]['price'])
        self.assertFalse(list((root / 'context/data/products').glob('*/metadata.json')))
        # The twelve quality-bar exemplars are copied byte-for-byte into the client harness, with a
        # private-material README, and never into a shipped storefront/theme location.
        exemplars = json.loads((root / '.agents/harness/exemplars.json').read_text())['exemplars']
        self.assertEqual(len(exemplars), 12)
        for entry in exemplars:
            copied = root / '.agents/harness/exemplars' / entry['file']
            self.assertEqual(hashlib.sha256(copied.read_bytes()).hexdigest(), entry['sha256'], entry['file'])
            self.assertEqual(copied.read_bytes(), (BOILERPLATES / entry['file']).read_bytes())
            shipped = [p for p in root.rglob(entry['file']) if '.git' not in p.parts and p != copied]
            self.assertEqual(shipped, [], entry['file'] + ' must only live in .agents/harness/exemplars/')
        readme = (root / '.agents/harness/exemplars/README.md').read_text()
        for phrase in ['private study material', 'third-party brand imagery', 'never published', 'never copied into']:
            self.assertIn(phrase, readme)
        resolved = subprocess.run(['python3', str(root / '.agents/harness/exemplars.py'), '--root', str(root), '--check'],
                                  capture_output=True, text=True)
        self.assertEqual(resolved.returncode, 0, resolved.stdout + resolved.stderr)
        self.assertEqual(json.loads(resolved.stdout)['source'], 'client')
        for runner in ['claude', 'opencode']:
            self.assertTrue((root / ('.' + runner) / 'skills/ecom-intake/SKILL.md').is_file())
        state = json.loads((root / 'context/state/run.json').read_text())
        self.assertTrue(all(stage['status'] == 'pending' for stage in state['stages'].values()))
        self.assertEqual(before, hashlib.sha256(source_config.read_bytes()).hexdigest())
        status = subprocess.run(['git', '-C', str(root), 'status', '--porcelain=v1', '--untracked-files=all'],
                                capture_output=True, text=True, check=True)
        self.assertEqual(status.stdout, '', 'Completed client must have no uncommitted files')
        for relative in ['context/README.md', 'context/intake/guidelines.md', 'context/intake/onboarding.md',
                         'context/data/product-template/metadata.json', '.claude/skills/ecom-intake',
                         '.opencode/skills/ecom-intake', '.agents/harness/exemplars/README.md',
                         '.agents/harness/exemplars/' + exemplars[0]['file']]:
            tracked = subprocess.run(['git', '-C', str(root), 'ls-files', '--error-unmatch', relative],
                                     capture_output=True, text=True)
            self.assertEqual(tracked.returncode, 0, relative + ' must be committed')
        if platform == 'wordpress':
            config = json.loads((root / 'agency.config.json').read_text())
            self.assertEqual(config['site']['title'], name)
            self.assertEqual(config['settings']['core']['brand_name'], name)
            self.assertNotIn('extends', config)
            modules = set(config['modules'])
            expected = (['email-automation', 'whatsapp-automation', 'pinterest-agent']
                        if tier == 'one-time'
                        else ['email-agent-premium', 'whatsapp-agent-premium', 'pinterest-agent-premium'])
            for module_id in expected:
                self.assertIn(module_id, modules, module_id + ' must be in the client composition')
            if tier == 'one-time':
                for module_id in ['email-agent-premium', 'whatsapp-agent-premium', 'pinterest-agent-premium']:
                    self.assertNotIn(module_id, modules)
                    self.assertFalse((root / 'modules' / module_id).exists(), module_id)
                self.assertFalse((root / 'docs/email-agent-premium.md').exists())
            else:
                # Premium modules run on tier-neutral engines, never on the one-time modules.
                for module_id in ['email-automation', 'whatsapp-automation', 'pinterest-agent']:
                    self.assertNotIn(module_id, modules)
                    self.assertFalse((root / 'modules' / module_id).exists(), module_id)
            for engine in ['marketing-data', 'whatsapp-engine', 'pinterest-engine']:
                self.assertIn(engine, modules, engine + ' engine must be composed')
            self.assertEqual(config.get('tier'), tier)
        else:
            # A client gets exactly one plugin tier: the admin lists only that tier's plugins.
            tier_file = (root / 'apps/admin/app/features/plugin-dashboard/plugin-tier.ts').read_text()
            self.assertIn('clientPluginTier = "%s"' % tier, tier_file)
            self.assertEqual(project['template']['plugin_tier'], tier)
            premium_files = [p for p in (root / 'apps/admin/app').rglob('*') if 'premium' in p.name]
            if tier == 'one-time':
                self.assertEqual(premium_files, [], 'one-time clients carry no premium plugin code')
                self.assertNotIn('PREMIUM', (root / 'apps/admin/.env.example').read_text())
                self.assertNotIn('agent-premium', (root / 'scripts/dashboard-preview/premium-pages.tsx').read_text())
            else:
                self.assertTrue((root / 'apps/admin/app/routes/app.email-agent-premium.tsx').is_file())
                for one_time in ['features/email-marketing', 'features/whatsapp-support', 'features/pinterest-agent',
                                 'routes/app.email-editor.tsx', 'routes/app.whatsapp.tsx', 'routes/app.pinterest-agent.tsx']:
                    self.assertFalse((root / 'apps/admin/app' / one_time).exists(), one_time)
                self.assertIn('CLIENT_PLUGIN_TIER = "premium"', (root / 'scripts/agency-scheduler.mjs').read_text())
            for engine in ['email-engine', 'whatsapp-engine', 'pinterest-engine']:
                self.assertTrue((root / 'apps/admin/app/features' / engine).is_dir(), engine)
            self.assertIn('Engines (shared by both tiers', plugins_md)
            self.assertEqual(sorted(plugin_ids), sorted(
                ['email', 'whatsapp', 'pinterest'] if tier == 'one-time'
                else ['email-premium', 'whatsapp-premium', 'pinterest-premium']))
            # Schema migrations and runtime contracts are source: without them the admin has no tables.
            self.assertTrue(list((root / 'apps/admin/prisma/migrations').glob('*/migration.sql')))
            self.assertTrue((root / 'contracts/agency/email/runtime-profile.v2.json').is_file())
            self.assertTrue((root / 'bunfig.toml').is_file())
        repeated = self.run_script(platform, name, tier)
        self.assertNotEqual(repeated.returncode, 0)
        self.assertIn('refusing to overwrite', repeated.stderr)

    def test_real_shopify_export_with_input_folders(self):
        self.assert_project('shopify', 'one-time')

    def test_real_shopify_premium_export(self):
        self.assert_project('shopify', 'premium', 'Premium Tier Co', 'premium-tier-co')

    def test_real_wordpress_export_with_input_folders(self):
        self.assert_project('wordpress', 'premium')

    def test_real_wordpress_one_time_export(self):
        self.assert_project('wordpress', 'one-time', 'One Time Tier Co', 'one-time-tier-co')


if __name__ == '__main__':
    unittest.main(verbosity=2)
