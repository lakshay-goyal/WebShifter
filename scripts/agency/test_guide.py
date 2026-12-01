"""Tests for the Shopify guides and the CLI's per-client env layout.  Run: python3 -m unittest discover -s scripts/agency"""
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
        for tier, html in ((t, guide.render(t)) for t in guide.TIERS):
            for task in re.findall(r'\./agency step \{\{SLUG\}\} ([a-z-]+)', html):
                self.assertIn(task, BUILD + MARKETING + ['fix'], f'{tier}: unknown task {task}')

    def test_every_cli_task_is_in_the_guide(self):
        for tier in guide.TIERS:
            html = guide.render(tier)
            shown = set(re.findall(r'\./agency step \{\{SLUG\}\} ([a-z-]+)', html))
            wanted = set(BUILD) | (set(MARKETING) if tier == 'one-time' else set())
            self.assertEqual(wanted - shown, set(), f'{tier} guide is missing steps')

    def test_premium_has_no_one_time_marketing(self):
        html = guide.render('premium')
        self.assertNotRegex(html, r'agency (step \{\{SLUG\}\} (email|whatsapp)-|marketing )')
        self.assertNotIn('Agent packages', html)
        self.assertIn('PINTEREST_ACCESS_TOKEN', html)
        one = guide.render('one-time')
        self.assertNotIn('id="SHOPIFY_ADMIN_TOKEN"', one)
        self.assertIn("const TIER = 'one-time'", one)

    def test_form_keys_match_the_example_config(self):
        example = re.findall(r'^([A-Z_]+)=', (HERE / 'client.example.env').read_text(), re.M)
        html = guide.render('premium')
        keys = re.findall(r"'([A-Z_]+)'", re.search(r'const KEYS = \[(.*?)\];', html).group(1))
        self.assertEqual(keys, example)
        for field in re.findall(r'<(?:input|select|textarea) id="([A-Z_]+)"', html):
            self.assertIn(field, keys)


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


if __name__ == '__main__':
    unittest.main()
