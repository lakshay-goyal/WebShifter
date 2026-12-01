"""Tests for the agency CLI generators.  Run: python3 -m unittest discover -s scripts/agency"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
GEN = HERE / 'gen.py'
CLI = HERE.parents[1] / 'agency'

BASE = {
    'CLIENT_NAME': 'Test Prints', 'SLUG': 'testprints', 'INDUSTRY': 'print-on-demand', 'STYLE': 'auto',
    'BRIEF': 'Doodle tees.\nPlayful.', 'COMPETITOR_URLS': 'https://www.a.com https://b.com',
    'INSPIRATION_URLS': 'https://c.com', 'SHOP': 'test-prints.myshopify.com', 'STORE_DOMAIN': 'testprints.in',
    'DNS_ZONE': 'testprints.in', 'APP_DOMAIN': 'app.testprints.in', 'PIN_DOMAIN': 'pinterest.testprints.in',
    'EP_DOMAIN': 'email.testprints.in', 'WAP_DOMAIN': 'whatsapp.testprints.in', 'PP_DOMAIN': 'pins.testprints.in',
    'ADMIN_PORT': '3101', 'PIN_PORT': '3102', 'EP_PORT': '3103', 'WAP_PORT': '3104', 'PP_PORT': '3105',
    'VPS_IP': '203.0.113.10', 'SHOPIFY_ADMIN_TOKEN': 'shpat_x', 'WABA_ID': '1', 'PHONE_NUMBER_ID': '2',
    'CURRENCY': 'INR', 'TIMEZONE': 'Asia/Kolkata', 'COUNTRY': 'IN',
}
SECRETS = ['SETTINGS_KEY', 'PIN_ENC_KEY', 'SESSION_SECRET', 'SCHEDULER_SECRET', 'BRIDGE_SECRET', 'PIN_VIEWER',
           'PIN_OPERATOR', 'PIN_FEED', 'PIN_WORKER', 'EP_OPERATOR', 'EP_VIEWER', 'EP_SOURCE', 'EP_WORKER',
           'EP_LINK_SECRET', 'WAP_VIEWER', 'WAP_OPERATOR', 'WAP_FEED', 'META_VERIFY_TOKEN', 'PP_VIEWER',
           'PP_OPERATOR', 'PP_FEED', 'PP_WORKER']


def env(**extra):
    e = {**os.environ, **BASE, **{k: f'{k.lower()}-' + 'x' * 40 for k in SECRETS}}
    e.update(extra)
    return e


def gen(*args, **extra):
    return subprocess.run([sys.executable, str(GEN), *args], env=env(**extra), capture_output=True, text=True, check=True)


def envfile(path):
    return dict(line.split('=', 1) for line in Path(path).read_text().splitlines() if line)


class DeployBundle(unittest.TestCase):
    def test_one_time_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            gen('deploy', tmp, TIER='one-time')
            admin = envfile(Path(tmp, 'admin.env'))
            pin = json.loads(admin['PINTEREST_AGENT_CONNECTIONS_JSON'])['test-prints.myshopify.com']['launch']
            self.assertEqual(pin['base_url'], 'https://pinterest.testprints.in')
            # The admin and the Pinterest service must hold the same role tokens.
            service = envfile(Path(tmp, 'pinterest.env'))
            self.assertEqual(admin['PIN_VIEWER'], service['PINTEREST_LAUNCH_VIEWER_TOKEN'])
            self.assertEqual(admin['PIN_FEED'], service['CLIENT_PINTEREST_FEED'])
            # Scheduler auth through the env fallbacks.
            sched = envfile(Path(tmp, 'scheduler.env'))
            self.assertEqual(sched['AGENCY_SCHEDULER_SECRET'], admin['EMAIL_AUTOMATION_WORKER_SECRET'])
            self.assertEqual(sched['AGENCY_SCHEDULER_SECRET'], admin['WHATSAPP_WORKER_SECRET'])
            self.assertNotIn('EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON', admin)
            merchant = json.loads(Path(tmp, 'pinterest', 'merchant-config.json').read_text())
            self.assertEqual(merchant['catalog_reader'], 'boilerplate_http')
            self.assertEqual(json.loads(Path(tmp, 'pinterest', 'keyword-research.json').read_text()), [])
            self.assertIn('3102', Path(tmp, 'site.caddy').read_text())
            subprocess.run(['bash', '-n', str(Path(tmp, 'deploy.sh'))], check=True)
            self.assertEqual(oct(Path(tmp, 'admin.env').stat().st_mode & 0o777), '0o600')

    def test_premium_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            gen('deploy', tmp, TIER='premium')
            admin = envfile(Path(tmp, 'admin.env'))
            self.assertNotIn('PIN_VIEWER', admin)
            ep = json.loads(admin['EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON'])['test-prints.myshopify.com']
            self.assertTrue(ep['base_url'].endswith('/'))
            tenant = json.loads(Path(tmp, 'email-premium', 'config.json').read_text())['tenants'][0]
            self.assertEqual(tenant['id'], 'testprints')  # the key is `id`, not tenant_id
            self.assertFalse(tenant['live_sending'])
            wa = json.loads(Path(tmp, 'wa-premium', 'production.json').read_text())['tenants'][0]
            self.assertEqual(wa['sources'][0]['options']['account_key'], '1:2')
            self.assertEqual(envfile(Path(tmp, 'wa-premium.env'))['CLIENT_FEED_TOKEN'], admin['WHATSAPP_PREMIUM_FEED_TOKEN'])
            pp = json.loads(Path(tmp, 'pin-premium', 'config.json').read_text())
            self.assertEqual(pp['source_provider'], 'boilerplate_http')
            self.assertIn('run daily', Path(tmp, 'premium.cron').read_text())
            subprocess.run(['bash', '-n', str(Path(tmp, 'deploy.sh'))], check=True)

    def test_live_sending_flag(self):
        with tempfile.TemporaryDirectory() as tmp:
            gen('deploy', tmp, TIER='premium', LIVE_SENDING='yes')
            self.assertTrue(json.loads(Path(tmp, 'email-premium', 'config.json').read_text())['tenants'][0]['live_sending'])


class Zones(unittest.TestCase):
    def test_vps_zone_names(self):
        with tempfile.TemporaryDirectory() as tmp:
            gen('zone', 'vps', f'{tmp}/z.json', TIER='premium')
            names = [r['name'] for r in json.loads(Path(tmp, 'z.json').read_text())]
            self.assertEqual(names, ['app', 'email', 'whatsapp', 'pins'])

    def test_domain_outside_zone_fails(self):
        with tempfile.TemporaryDirectory() as tmp, self.assertRaises(subprocess.CalledProcessError):
            gen('zone', 'vps', f'{tmp}/z.json', TIER='one-time', APP_DOMAIN='app.other.com')


class Inputs(unittest.TestCase):
    def test_inputs_are_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            gen('inputs', tmp, TIER='one-time')
            gen('inputs', tmp, TIER='one-time', BRIEF='Changed brief')
            onboarding = Path(tmp, 'context', 'intake', 'onboarding.md').read_text()
            self.assertEqual(onboarding.count('<!-- agency-config:start -->'), 1)
            self.assertIn('Changed brief', onboarding)
            refs = json.loads(Path(tmp, 'context', 'assets', 'moodboard', 'references', 'urls.json').read_text())
            self.assertEqual([r['id'] for r in refs['references']], ['c-com', 'a-com', 'b-com'])
            self.assertEqual(refs['references'][0]['priority'], 'primary')
            style = json.loads(Path(tmp, 'context', 'intake', 'style.json').read_text())
            self.assertEqual(style['industry'], 'print-on-demand')


class Cli(unittest.TestCase):
    def test_cli_parses(self):
        subprocess.run(['bash', '-n', str(CLI)], check=True)
        out = subprocess.run([str(CLI), 'help'], capture_output=True, text=True, check=True).stdout
        for cmd in ('new', 'step', 'status', 'preview', 'approve', 'seo', 'marketing', 'shopify', 'server', 'live', 'check'):
            self.assertIn(f'./agency {cmd}', out)


if __name__ == '__main__':
    unittest.main()
