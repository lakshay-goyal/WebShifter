"""Tests for the four client guides and the CLI's per-client env layout.  Run: python3 -m unittest discover -s scripts/agency"""
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CLI = ROOT / 'agency'
sys.path.insert(0, str(HERE))
import guide  # noqa: E402


def cli_tasks(name):
    return re.search(rf'^{name}="([^"]+)"', CLI.read_text(), re.M).group(1).split()


BUILD, MARKETING = cli_tasks('TASKS_BUILD'), cli_tasks('TASKS_MARKETING')


class GuideTest(unittest.TestCase):
    def test_generated_files_are_current(self):
        self.assertEqual(guide.main(['--check']), 0, 'run python3 scripts/agency/guide.py')

    def test_every_step_command_exists_in_the_cli(self):
        for (platform, tier), html in ((g, guide.render(*g)) for g in guide.GUIDES):
            for task in re.findall(r'\./agency step \{\{SLUG\}\} ([a-z-]+)', html):
                self.assertIn(task, BUILD + MARKETING + ['fix'], f'{platform}-{tier}: unknown task {task}')

    def test_every_cli_task_is_in_the_guide(self):
        for platform, tier in guide.GUIDES:
            html = guide.render(platform, tier)
            shown = set(re.findall(r'\./agency step \{\{SLUG\}\} ([a-z-]+)', html))
            wanted = set(BUILD) | (set(MARKETING) if tier == 'one-time' else set())
            self.assertEqual(wanted - shown, set(), f'{platform}-{tier} guide is missing steps')

    def test_premium_has_no_one_time_marketing(self):
        for platform in guide.PLATFORMS:
            html = guide.render(platform, 'premium')
            self.assertNotRegex(html, r'agency (step \{\{SLUG\}\} (email|whatsapp)-|marketing )', platform)
            self.assertNotIn('Agent packages', html)
            self.assertNotIn('Agency Agents → Packages', html)
            self.assertIn('PINTEREST_ACCESS_TOKEN', html)
            one = guide.render(platform, 'one-time')
            self.assertNotIn('id="SHOPIFY_ADMIN_TOKEN"', one)
            self.assertIn("const TIER = 'one-time'", one)

    def test_form_keys_match_the_example_config(self):
        example = re.findall(r'^([A-Z_]+)=', (HERE / 'client.example.env').read_text(), re.M)
        for platform in guide.PLATFORMS:
            html = guide.render(platform, 'premium')
            keys = re.findall(r"'([A-Z_]+)'", re.search(r'const KEYS = \[(.*?)\];', html).group(1))
            self.assertEqual(keys, [k for k in example if k not in guide.NOT_ON[platform]], platform)
            self.assertIn('PLATFORM', keys)
            for field in re.findall(r'<(?:input|select|textarea) id="([A-Z_]+)"', html):
                self.assertIn(field, keys, platform)

    def test_wordpress_guides_stay_on_wordpress(self):
        for tier in guide.TIERS:
            html = guide.render('wordpress', tier)
            self.assertIn("PLATFORM = 'wordpress'", html)
            self.assertIn('WordPress · ', html)
            # The Shopify-only command never appears; hosting and launch are ./agency server and live.
            self.assertNotRegex(html, r'\./agency shopify ')
            self.assertIn('./agency server {{SLUG}}', html)
            self.assertIn('./agency live {{SLUG}}', html)
            self.assertNotIn('hands-on for now', html)
            self.assertNotIn('Shopify admin', html)
            self.assertNotIn('Hydrogen', html)
            self.assertIn(f'href="shopify-{tier}.html"', html)
        self.assertIn('href="wordpress-one-time.html"', guide.render('shopify', 'one-time'))


class ClientEnvTest(unittest.TestCase):
    def run_cli(self, clients, *args):
        e = {**os.environ, 'AGENCY_CLIENTS_DIR_OVERRIDE': str(clients)}
        return subprocess.run([str(CLI), *args], capture_output=True, text=True, env=e)

    def test_legacy_config_moves_into_the_client_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            clients = Path(tmp)
            folder = clients / 'acme-furniture-shopify'
            folder.mkdir()
            (clients / 'acme.env').write_text("CLIENT_NAME='Acme Furniture'\nSLUG=acme\nTIER=one-time\n")
            (clients / 'acme.generated.env').write_text(f'SESSION_SECRET=s3cret\nCLIENT_DIR={folder}\n')
            r = self.run_cli(clients, 'step', 'acme')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertFalse((clients / 'acme.env').exists())
            self.assertFalse((clients / 'acme.generated.env').exists())
            self.assertIn('SLUG=acme', (folder / '.env.client').read_text())
            self.assertEqual((folder / '.env.client.generated').read_text(), 'SESSION_SECRET=s3cret\n')
            self.assertEqual(oct((folder / '.env.client').stat().st_mode & 0o777), '0o600')
            # Found again by slug, now from inside the folder.
            self.assertEqual(self.run_cli(clients, 'step', 'acme').returncode, 0)

    def test_config_is_found_when_the_folder_name_differs_from_the_slug(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'acme-furniture-shopify'
            folder.mkdir()
            (folder / '.env.client').write_text("CLIENT_NAME='Acme Furniture'\nSLUG='acme'\nTIER=premium\n")
            r = self.run_cli(Path(tmp), 'step', 'acme')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertNotIn('email-profile', r.stdout)
            self.assertNotEqual(self.run_cli(Path(tmp), 'step', 'other').returncode, 0)

    def test_step_dry_run_writes_the_one_task_prompt(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'acme-shopify'
            folder.mkdir()
            (folder / '.env.client').write_text("CLIENT_NAME=Acme\nSLUG=acme\nTIER=premium\n")
            r = self.run_cli(Path(tmp), 'step', 'acme', 'research', 'add brand X', '--dry-run')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('Do this task only', r.stdout)
            self.assertIn('context/runbook/research.md', r.stdout)
            self.assertIn('add brand X', r.stdout)
            self.assertNotEqual(self.run_cli(Path(tmp), 'step', 'acme', 'email-plan', '--dry-run').returncode, 0)
            self.assertNotEqual(self.run_cli(Path(tmp), 'step', 'acme', 'pick', '--dry-run').returncode, 0)

    def test_new_reads_the_config_from_stdin(self):
        with tempfile.TemporaryDirectory() as tmp:
            e = {**os.environ, 'AGENCY_CLIENTS_DIR_OVERRIDE': tmp}
            cfg = "CLIENT_NAME='Acme Furniture'\nSLUG=acme\nTIER=one-time\nINDUSTRY=furniture\nBRIEF='two\nlines'\n"
            r = subprocess.run([str(CLI), 'new', '--dry-run'], input=cfg, capture_output=True, text=True, env=e)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('acme-furniture-shopify/.env.client', r.stdout)
            bad = subprocess.run([str(CLI), 'new', '--dry-run'], input='hello', capture_output=True, text=True, env=e)
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn('not a client config', bad.stderr)

    def test_new_quotes_a_hand_edited_config(self):
        with tempfile.TemporaryDirectory() as tmp:
            e = {**os.environ, 'AGENCY_CLIENTS_DIR_OVERRIDE': tmp}
            cfg = ("CLIENT_NAME=Acme Furniture\nSLUG=acme\nTIER=one-time\nINDUSTRY=furniture\n"
                   "BRIEF=It's \"cosy\" (really) — 🐾 & more\nAUDIENCE='O'\\''Brien\n& co'\n")
            r = subprocess.run([str(CLI), 'new', '--dry-run'], input=cfg, capture_output=True, text=True, env=e)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('acme-furniture-shopify/.env.client', r.stdout)

    def test_boilerplate_gitignore_hides_the_client_env(self):
        for platform in ('shopify', 'wordpress'):
            gitignore = (ROOT / 'boilerplate' / f'{platform}-boilerplate' / '.gitignore').read_text()
            with tempfile.TemporaryDirectory() as tmp:
                subprocess.run(['git', 'init', '-q', tmp], check=True)
                Path(tmp, '.gitignore').write_text(gitignore)
                for path in ('.env.client', '.env.client.generated', '.env.deploy/admin.env'):
                    r = subprocess.run(['git', '-C', tmp, 'check-ignore', '-q', path])
                    self.assertEqual(r.returncode, 0, f'{path} is not ignored by the {platform} boilerplate')
            for line in ('/.env.client', '/.env.client.generated', '/.env.deploy/'):
                self.assertIn(line, gitignore.splitlines(), platform)

    def test_wordpress_client_runs_the_build_and_hosting_steps_but_not_the_shopify_command(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'acme-wordpress'
            folder.mkdir()
            (folder / '.env.client').write_text("CLIENT_NAME=Acme\nSLUG=acme\nPLATFORM=wordpress\nTIER=one-time\nSTORE_DOMAIN=acme.com\nVPS_IP=203.0.113.10\n")
            r = self.run_cli(Path(tmp), 'step', 'acme', 'admin-model', '--dry-run')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('WordPress', r.stdout)
            self.assertIn('WordPress admin', r.stdout)
            self.assertNotIn('Shopify', r.stdout)
            self.assertEqual(self.run_cli(Path(tmp), 'step', 'acme', 'email-plan', '--dry-run').returncode, 0)
            r = self.run_cli(Path(tmp), 'shopify', 'acme', '--dry-run')
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('./agency server acme', r.stderr)
            self.assertIn('docs/wordpress-one-time.html', r.stderr)
            # Hosting and launch are automated for WordPress too: the VPS at preview.<domain>, then the real domain.
            r = self.run_cli(Path(tmp), 'server', 'acme', '--dry-run')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('preview.acme.com', r.stdout)
            self.assertNotIn('shopify app', r.stderr)
            r = self.run_cli(Path(tmp), 'live', 'acme', '--dry-run')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('launch.sh', r.stderr)

    def test_new_creates_a_wordpress_client_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            e = {**os.environ, 'AGENCY_CLIENTS_DIR_OVERRIDE': tmp}
            cfg = "CLIENT_NAME='Acme Furniture'\nSLUG=acme\nPLATFORM=wordpress\nTIER=premium\nINDUSTRY=furniture\n"
            r = subprocess.run([str(CLI), 'new', '--dry-run'], input=cfg, capture_output=True, text=True, env=e)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('acme-furniture-wordpress/.env.client', r.stdout)
            self.assertIn('create-client.sh wordpress', r.stderr)
            bad = subprocess.run([str(CLI), 'new', '--dry-run'], input=cfg.replace('wordpress', 'wix'), capture_output=True, text=True, env=e)
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn('PLATFORM must be shopify or wordpress', bad.stderr)

if __name__ == '__main__':
    unittest.main()
