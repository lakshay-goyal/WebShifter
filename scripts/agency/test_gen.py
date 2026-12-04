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


WP_SECRETS = ['VPS_DB_PASSWORD', 'VPS_DB_ROOT_PASSWORD', 'VPS_WP_ADMIN_PASSWORD', 'VPS_PREVIEW_PASSWORD'] + [
    'VPS_WP_' + k for k in ('AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY',
                            'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT')]
WP = {'PLATFORM': 'wordpress', 'SHOP': '', 'SHOPIFY_ADMIN_TOKEN': '', 'EMAIL_FROM': 'Test Prints <hi@mail.testprints.in>',
      'RESEND_API_KEY': 're_' + 'k' * 30, 'WA_TOKEN': 'wa-token-' + 'w' * 30, 'OPENROUTER_API_KEY': 'or-' + 'o' * 30,
      **{k: k.lower() + '-' + 'y' * 40 for k in WP_SECRETS}}


def wpgen(*args, **extra):
    return gen(*args, **{**WP, **extra})


def tree(root):
    return {str(p.relative_to(root)): p for p in Path(root).rglob('*') if p.is_file()}


class WordPressBundle(unittest.TestCase):
    def test_one_time_preview_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            wpgen('deploy', tmp, TIER='one-time')
            files = set(tree(tmp))
            for f in ('compose.yaml', 'db.env', 'wp.env', 'install.env', 'site.caddy', 'wordpress.cron', 'deploy.sh',
                      'launch.sh', 'pinterest.env', 'pinterest/merchant-config.json'):
                self.assertIn(f, files)
            self.assertNotIn('admin.env', files)        # no Shopify admin app
            self.assertNotIn('scheduler.env', files)
            compose = Path(tmp, 'compose.yaml').read_text()
            self.assertIn('mariadb:10.11', compose)
            self.assertIn('infrastructure/docker/wordpress/Dockerfile', compose)
            self.assertIn('web/app/uploads', compose)
            self.assertNotIn('mailpit', compose)
            wp = envfile(Path(tmp, 'wp.env'))
            self.assertEqual(wp['WP_ENV'], 'production')
            self.assertEqual(wp['WP_HOME'], 'https://preview.testprints.in')
            self.assertEqual(wp['WP_SITEURL'], 'https://preview.testprints.in/wp')
            for k in ('DISALLOW_FILE_EDIT', 'DISALLOW_FILE_MODS', 'DISABLE_WP_CRON'):
                self.assertEqual(wp[k], 'true', k)
            self.assertEqual(wp['AUTH_KEY'], WP['VPS_WP_AUTH_KEY'])
            self.assertEqual(wp['DB_PASSWORD'], envfile(Path(tmp, 'db.env'))['MARIADB_PASSWORD'])
            self.assertEqual(wp['AGENCY_AGENTS_ENCRYPTION_KEY'], env()['SETTINGS_KEY'])
            self.assertEqual(wp['AGENCY_EMAIL_AUTOMATION_FROM_ADDRESS'], 'hi@mail.testprints.in')
            self.assertEqual(wp['AGENCY_MARKETING_DATA_RESEND_API_KEY'], WP['RESEND_API_KEY'])
            # WordPress and the Pinterest service hold the same role tokens; the agent reads the site's own feed.
            pin = envfile(Path(tmp, 'pinterest.env'))
            self.assertEqual(wp['AGENCY_PINTEREST_AGENT_FEED_TOKEN'], pin['CLIENT_PINTEREST_FEED'])
            self.assertEqual(wp['AGENCY_PINTEREST_AGENT_VIEWER_TOKEN'], pin['PINTEREST_LAUNCH_VIEWER_TOKEN'])
            self.assertEqual(wp['AGENCY_PINTEREST_AGENT_SERVICE_URL'], 'https://pinterest.testprints.in')
            merchant = json.loads(Path(tmp, 'pinterest', 'merchant-config.json').read_text())
            self.assertEqual(merchant['merchant']['store_platform'], 'woocommerce')
            self.assertEqual(merchant['merchant']['image_hosts'], ['testprints.in'])
            self.assertEqual(merchant['source_options']['snapshot_url'],
                             'https://testprints.in/wp-json/agency/v1/pinterest/snapshot?profile=launch')
            caddy = Path(tmp, 'site.caddy').read_text()
            self.assertIn('preview.testprints.in {', caddy)
            self.assertIn('basic_auth', caddy)
            self.assertIn('reverse_proxy 127.0.0.1:3101', caddy)
            self.assertNotIn('\ntestprints.in {', '\n' + caddy)   # the main domain waits for launch day
            cron = Path(tmp, 'wordpress.cron').read_text()
            self.assertIn('*/5 * * * * root', cron)
            self.assertIn('cron event run --due-now', cron)
            self.assertIn('infrastructure/scripts/backup.sh', cron)
            launch = Path(tmp, 'launch.sh').read_text()
            self.assertIn("search-replace \"$OLD\" \"$NEW\" --all-tables --precise --dry-run", launch)
            self.assertIn("OLD='https://preview.testprints.in'; NEW='https://testprints.in'", launch)
            self.assertLess(launch.index('db export'), launch.index('--all-tables --precise --report'))
            self.assertIn('blog_public 1', launch)
            for script in ('deploy.sh', 'launch.sh'):
                subprocess.run(['bash', '-n', str(Path(tmp, script))], check=True)
                self.assertEqual(oct(Path(tmp, script).stat().st_mode & 0o777), '0o755')
            self.assertNotIn('shopify', ''.join(p.read_text() for p in tree(tmp).values()).lower())

    def test_premium_bundle_reads_the_wordpress_feeds(self):
        with tempfile.TemporaryDirectory() as tmp:
            wpgen('deploy', tmp, TIER='premium')
            wp = envfile(Path(tmp, 'wp.env'))
            tenant = json.loads(Path(tmp, 'email-premium', 'config.json').read_text())['tenants'][0]
            self.assertEqual(tenant['sources'], [{'kind': 'http_snapshot', 'options': {
                'url': 'https://testprints.in/wp-json/agency-email-premium/v1/snapshot', 'token_env': 'EP_SOURCE'}}])
            self.assertEqual(wp['AGENCY_EMAIL_AGENT_PREMIUM_SNAPSHOT_TOKEN'], envfile(Path(tmp, 'email-premium.env'))['EP_SOURCE'])
            self.assertEqual(wp['AGENCY_EMAIL_AGENT_PREMIUM_SERVICE_URL'], 'https://email.testprints.in')
            wa = json.loads(Path(tmp, 'wa-premium', 'production.json').read_text())['tenants'][0]
            self.assertEqual(wa['store_platform'], 'WOOCOMMERCE')
            self.assertNotIn('shopify_domain', wa)
            self.assertEqual(wa['sources'][0]['options']['url'], 'https://testprints.in/wp-json/agency-whatsapp-premium/v1/feed')
            self.assertEqual(wp['AGENCY_WHATSAPP_AGENT_PREMIUM_FEED_TOKEN'], envfile(Path(tmp, 'wa-premium.env'))['CLIENT_FEED_TOKEN'])
            pp = json.loads(Path(tmp, 'pin-premium', 'config.json').read_text())
            self.assertEqual(pp['source_options']['snapshot_url'], 'https://testprints.in/wp-json/agency/v1/pinterest/snapshot?profile=premium')
            self.assertEqual(pp['allowed_product_hosts'], ['testprints.in'])
            self.assertEqual(wp['AGENCY_PINTEREST_AGENT_PREMIUM_FEED_TOKEN'], envfile(Path(tmp, 'pin-premium.env'))['CLIENT_PINTEREST_FEED'])
            self.assertNotIn('AGENCY_PINTEREST_AGENT_FEED_TOKEN', wp)   # one-time agent not on premium
            self.assertIn('run daily', Path(tmp, 'premium.cron').read_text())
            self.assertIn('email.testprints.in {', Path(tmp, 'site.caddy').read_text())

    def test_no_secret_in_a_world_readable_file(self):
        secrets = [val for key, val in {**env(), **WP}.items()
                   if key in SECRETS + WP_SECRETS + ['RESEND_API_KEY', 'WA_TOKEN', 'OPENROUTER_API_KEY']]
        for tier in ('one-time', 'premium'):
            for launched in ('no', 'yes'):
                with tempfile.TemporaryDirectory() as tmp:
                    wpgen('deploy', tmp, TIER=tier, WP_LAUNCHED=launched)
                    for name, path in tree(tmp).items():
                        if path.stat().st_mode & 0o044:
                            text = path.read_text()
                            for secret in secrets:
                                self.assertNotIn(secret, text, f'{tier}/{launched}: {name}')
                        else:
                            self.assertTrue(name.endswith('.env'), name)

    def test_launch_day_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            wpgen('deploy', tmp, TIER='one-time', WP_LAUNCHED='yes')
            wp = envfile(Path(tmp, 'wp.env'))
            self.assertEqual(wp['WP_HOME'], 'https://testprints.in')
            self.assertEqual(wp['WP_SITEURL'], 'https://testprints.in/wp')
            caddy = Path(tmp, 'site.caddy').read_text()
            self.assertTrue(caddy.startswith('testprints.in {'))
            self.assertIn('www.testprints.in, preview.testprints.in {\n  redir https://testprints.in{uri} permanent', caddy)
            self.assertNotIn('basic_auth', caddy)

    def test_missing_server_secret_stops(self):
        with tempfile.TemporaryDirectory() as tmp, self.assertRaises(subprocess.CalledProcessError):
            wpgen('deploy', tmp, TIER='one-time', VPS_DB_PASSWORD='')

    def test_vps_zone_is_preview_and_agents(self):
        with tempfile.TemporaryDirectory() as tmp:
            wpgen('zone', 'vps', f'{tmp}/z.json', TIER='one-time')
            self.assertEqual([r['name'] for r in json.loads(Path(tmp, 'z.json').read_text())], ['preview', 'pinterest'])
            wpgen('zone', 'vps', f'{tmp}/z.json', TIER='premium')
            self.assertEqual([r['name'] for r in json.loads(Path(tmp, 'z.json').read_text())], ['preview', 'email', 'whatsapp', 'pins'])

    def test_launch_zone_points_the_domain_at_the_vps(self):
        with tempfile.TemporaryDirectory() as tmp:
            wpgen('zone', 'wordpress', f'{tmp}/z.json', TIER='one-time')
            records = json.loads(Path(tmp, 'z.json').read_text())
            self.assertEqual([(r['name'], r['type'], r['records'][0]['content']) for r in records],
                             [('@', 'A', '203.0.113.10'), ('www', 'CNAME', 'testprints.in.')])

    def test_preview_outside_an_agency_zone_is_printed_not_fatal(self):
        with tempfile.TemporaryDirectory() as tmp:
            r = wpgen('zone', 'vps', f'{tmp}/z.json', TIER='one-time', DNS_ZONE='agency.com', PIN_DOMAIN='pinterest.acme.agency.com')
            self.assertIn('preview.testprints.in is not inside the DNS zone agency.com', r.stdout)
            self.assertEqual([r['name'] for r in json.loads(Path(tmp, 'z.json').read_text())], ['pinterest.acme'])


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


    def wp_client(self, tmp, tier='one-time'):
        folder = Path(tmp) / 'acme-wordpress'
        folder.mkdir()
        (folder / '.env.client').write_text(f"CLIENT_NAME=Acme\nSLUG=acme\nPLATFORM=wordpress\nTIER={tier}\n"
                                            "STORE_DOMAIN=acme.com\nVPS_IP=203.0.113.10\n")
        return folder

    def run_cli(self, tmp, *args):
        e = {**os.environ, 'AGENCY_CLIENTS_DIR_OVERRIDE': str(tmp)}
        return subprocess.run(['/bin/bash', str(CLI), *args], capture_output=True, text=True, env=e)

    def test_wordpress_server_dry_run_makes_secrets_once(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = self.wp_client(tmp)
            r = self.run_cli(tmp, 'server', 'acme', '--dry-run')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('preview', r.stdout)
            self.assertIn('bash /srv/acme/deploy/deploy.sh', r.stderr)
            self.assertIn('--exclude /wordpress/site/web/app/uploads', r.stderr)
            generated = (folder / '.env.client.generated').read_text()
            for key in WP_SECRETS:
                self.assertIn(f'\n{key}=', '\n' + generated)
            self.assertEqual(oct((folder / '.env.client.generated').stat().st_mode & 0o777), '0o600')
            wp_env = (folder / '.env.deploy' / 'wp.env').read_text()
            self.assertEqual(self.run_cli(tmp, 'server', 'acme', '--dry-run').returncode, 0)
            self.assertEqual((folder / '.env.client.generated').read_text(), generated)   # reused, not remade
            self.assertEqual((folder / '.env.deploy' / 'wp.env').read_text(), wp_env)

    def test_wordpress_live_dry_run_keeps_the_preview_bundle(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = self.wp_client(tmp, 'premium')
            self.assertEqual(self.run_cli(tmp, 'server', 'acme', '--dry-run').returncode, 0)
            r = self.run_cli(tmp, 'live', 'acme', '--dry-run')
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('launch.sh --dry-run', r.stderr)
            self.assertLess(r.stderr.index('launch.sh --dry-run'), r.stderr.index('deploy/launch.sh\n'))
            self.assertIn('seo-agents local . --site-url https://acme.com', r.stderr)
            self.assertIn('CNAME www', r.stdout)
            self.assertIn('WP_HOME=https://preview.acme.com', (folder / '.env.deploy' / 'wp.env').read_text())
            self.assertNotIn('WP_LAUNCHED', (folder / '.env.client.generated').read_text())


if __name__ == '__main__':
    unittest.main()
