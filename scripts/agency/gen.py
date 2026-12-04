#!/usr/bin/env python3
"""File generators for the `agency` CLI. Reads every value from the environment
(the client's clients/<name>-<platform>/.env.client plus .env.client.generated, loaded by `agency`).

    gen.py inputs <client_dir>     write context/ inputs from the config
    gen.py deploy <out_dir>        write the VPS bundle: env files, agent configs, Caddy site, cron, deploy.sh
                                   (PLATFORM=wordpress: compose.yaml, wp.env, WP-Cron + backup cron, launch.sh too)
    gen.py zone <kind> <out_file>  write a Hostinger DNS zone file (kind: vps | shopify | wordpress)
"""
import json
import os
import re
import shlex
import sys
from datetime import date
from email.utils import parseaddr
from pathlib import Path
from urllib.parse import urlparse

E = os.environ
AGENTS = Path(__file__).resolve().parents[2] / 'agents'


def v(key, default=''):
    return E.get(key, default).strip()


def need(*keys):
    missing = [k for k in keys if not v(k)]
    if missing:
        sys.exit('Missing in the client config: ' + ', '.join(missing))


def urls(key):
    return [u for u in re.split(r'[\s,]+', v(key)) if u]


def kebab(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:60] or 'site'


def write(path, text, mode=0o644):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    path.chmod(mode)


def envfile(pairs):
    lines = []
    for key, value in pairs:
        if value is None or value == '':
            continue
        value = str(value)
        if '\n' in value:
            raise SystemExit(f'{key} must be a single line')
        lines.append(f'{key}={value}')  # docker --env-file: no quoting, value taken literally
    return '\n'.join(lines) + '\n'


# ── context/ inputs ──────────────────────────────────────────────────────────

START, END = '<!-- agency-config:start -->', '<!-- agency-config:end -->'


def inputs(client_dir):
    root = Path(client_dir)
    ctx = root / 'context'
    need('CLIENT_NAME', 'INDUSTRY', 'TIER')
    today = date.today().isoformat()

    style = {
        'schema_version': 1,
        'industry': v('INDUSTRY'),
        'style': v('STYLE', 'auto') or 'auto',
        'audience': v('AUDIENCE') or 'Unknown',
        'price_range': v('PRICE_RANGE') or 'Unknown',
        'source': f'agency client config, {today}',
        'rule': 'style "auto" means: choose the family from the brief, then the industry default in .agents/harness/STYLE-FAMILIES.md',
    }
    write(ctx / 'intake' / 'style.json', json.dumps(style, indent=2) + '\n')

    answers = [
        ('A1', 'Business name', v('CLIENT_NAME')),
        ('A2', 'Industry', v('INDUSTRY')),
        ('A3', 'What the business does, what makes it different, what the client said about the look', v('BRIEF') or 'Unknown'),
        ('A4', 'Target customer', v('AUDIENCE') or 'Unknown'),
        ('A5', 'Price range', v('PRICE_RANGE') or 'Unknown'),
        ('A6', 'Wanted style', (v('STYLE') or 'auto') + (' (agency to choose from industry and brief)' if (v('STYLE') or 'auto') == 'auto' else '')),
        ('A7', 'Competitors named by the client', ', '.join(urls('COMPETITOR_URLS')) or 'Unknown'),
        ('A8', 'Websites the client likes', ', '.join(urls('INSPIRATION_URLS')) or 'Unknown'),
        ('A9', 'Public shop domain', v('STORE_DOMAIN') or 'Unknown'),
        ('A10', 'Country, currency, time zone', ' / '.join(x for x in (v('COUNTRY'), v('CURRENCY'), v('TIMEZONE')) if x) or 'Unknown'),
        ('A11', 'Plugin tier', v('TIER')),
        ('A12', 'Files supplied by the client', 'context/intake/client-files/' if v('CLIENT_FILES') else 'None yet'),
    ]
    block = [START, f'Source: agency client config, entered by the agency on {today}. Question IDs are stable.', '']
    for qid, question, answer in answers:
        block.append(f'**{qid}. {question}**')
        block.append('')
        block.extend(str(answer).splitlines() or ['Unknown'])
        block.append('')
    block.append(END)
    block = '\n'.join(block)

    onboarding = ctx / 'intake' / 'onboarding.md'
    text = onboarding.read_text() if onboarding.exists() else f'# Business onboarding — {v("CLIENT_NAME")}\n\n## Original questionnaire and answers\n\n'
    if START in text and END in text:
        text = text[:text.index(START)] + block + text[text.index(END) + len(END):]
    elif '## Original questionnaire and answers' in text:
        head, tail = text.split('## Original questionnaire and answers', 1)
        # Drop the template's instruction paragraph, keep every later section.
        rest = tail[tail.index('\n## '):] if '\n## ' in tail else ''
        text = head + '## Original questionnaire and answers\n\n' + block + '\n' + rest
    else:
        text = text.rstrip() + '\n\n## Original questionnaire and answers\n\n' + block + '\n'
    text = text.replace('Status: awaiting client answers. This is a blank intake container, not a completed brief.',
                        f'Status: answers supplied by the agency on {today}; anything marked Unknown is still open.')
    write(onboarding, text)

    refs_path = ctx / 'assets' / 'moodboard' / 'references' / 'urls.json'
    if refs_path.exists():
        print(f'kept existing {refs_path.relative_to(root)}')
    else:
        refs, seen = [], set()
        for i, url in enumerate(urls('INSPIRATION_URLS')):
            rid = kebab(urlparse(url).netloc.removeprefix('www.'))
            if rid in seen:
                continue
            seen.add(rid)
            refs.append({'id': rid, 'name': urlparse(url).netloc.removeprefix('www.'), 'url': url, 'kind': 'storefront',
                         'study_focus': 'Layout, art direction and merchandising the client likes; adapt the moves, never copy assets.',
                         'priority': 'primary' if i == 0 else 'supporting'})
        for url in urls('COMPETITOR_URLS'):
            rid = kebab(urlparse(url).netloc.removeprefix('www.'))
            if rid in seen:
                continue
            seen.add(rid)
            refs.append({'id': rid, 'name': urlparse(url).netloc.removeprefix('www.'), 'url': url, 'kind': 'storefront',
                         'study_focus': 'Direct competitor named by the client: category conventions, price band, gaps to exploit.',
                         'priority': 'supporting'})
        if refs:
            write(refs_path, json.dumps({'schema_version': 1, 'references': refs}, indent=2) + '\n')
            print(f'wrote {len(refs)} reference sites to {refs_path.relative_to(root)}')


# ── VPS bundle ───────────────────────────────────────────────────────────────

def agent_bundle(out, wordpress):
    """Agent configs, env files and start-up script for the client's tier. Returns (caddy sites, health lines, services).
    Shopify agents read the admin app's feeds; WordPress agents read the site's own /wp-json feeds on STORE_DOMAIN."""
    slug, shop = v('SLUG'), v('SHOP')
    app = 'https://' + v('APP_DOMAIN')
    store = 'https://' + v('STORE_DOMAIN')
    srv = f'/srv/{slug}'
    premium = v('TIER') == 'premium'
    live = v('LIVE_SENDING').lower() in ('yes', 'true', '1')
    sites, health, services = [], [], []
    host = v('STORE_DOMAIN')
    # Where each agent reads the shop: WordPress serves its own token-protected feeds.
    if wordpress:
        pin_feed = f'{store}/wp-json/agency/v1/pinterest/snapshot?profile=launch'
        pp_feed = f'{store}/wp-json/agency/v1/pinterest/snapshot?profile=premium'
        ep_sources = [{'kind': 'http_snapshot', 'options': {
            'url': f'{store}/wp-json/agency-email-premium/v1/snapshot', 'token_env': 'EP_SOURCE'}}]
        wa_feed = f'{store}/wp-json/agency-whatsapp-premium/v1/feed'
        image_hosts = [host]
    else:
        pin_feed = f'{app}/api/pinterest-agent/snapshot?shop={shop}&profile=launch'
        pp_feed = f'{app}/api/pinterest-agent/snapshot?shop={shop}&profile=premium'
        ep_sources = [
            {'kind': 'shopify', 'options': {'shop_domain': shop, 'token_env': 'SHOPIFY_ADMIN_TOKEN'}},
            {'kind': 'http_snapshot', 'options': {'url': f'{app}/api/email-agent-premium/snapshot?shop={shop}', 'token_env': 'EP_SOURCE'}}]
        wa_feed = f'{app}/api/whatsapp-premium-feed'
        image_hosts = ['cdn.shopify.com']

    if not premium:
        pin = out / 'pinterest'
        write(pin / 'service-connections.json', json.dumps({'tenants': [{
            'tenant_id': slug, 'configuration_path': 'merchant-config.json',
            'state_directory': f'/data/state/{slug}',
            'viewer_token_environment': 'PINTEREST_LAUNCH_VIEWER_TOKEN',
            'operator_token_environment': 'PINTEREST_LAUNCH_OPERATOR_TOKEN'}]}, indent=2) + '\n')
        merchant = json.loads((AGENTS / 'pinterest_agent' / 'examples' / 'merchant-config.json').read_text())
        merchant['merchant'].update({
            'tenant_id': slug, 'brand_name': v('CLIENT_NAME'), 'storefront_url': store,
            'store_platform': 'woocommerce' if wordpress else 'shopify', 'market': v('COUNTRY') or 'US',
            'image_hosts': image_hosts, 'board_ids_by_category': {}, 'setup_evidence': []})
        merchant.update({
            'catalog_path': 'merchant-catalog.json', 'research_path': 'keyword-research.json',
            'catalog_reader': 'boilerplate_http',
            'source_options': {'snapshot_url': pin_feed,
                               'feed_token_environment': 'CLIENT_PINTEREST_FEED'},
            'output_directory': '/data/handoff', 'publishing_database_path': f'/data/{slug}/publication.sqlite3'})
        write(pin / 'merchant-config.json', json.dumps(merchant, indent=2) + '\n')
        # Required paths. The live catalog comes from the admin feed (boilerplate_http);
        # keyword research starts empty rather than shipping the example's synthetic keywords.
        catalog = json.loads((AGENTS / 'pinterest_agent' / 'examples' / 'merchant-catalog.json').read_text())
        catalog.update({'tenant_id': slug, 'products': []})
        write(pin / 'merchant-catalog.json', json.dumps(catalog, indent=2) + '\n')
        write(pin / 'keyword-research.json', '[]\n')
        write(out / 'pinterest.env', envfile([
            ('PINTEREST_LAUNCH_VIEWER_TOKEN', v('PIN_VIEWER')), ('PINTEREST_LAUNCH_OPERATOR_TOKEN', v('PIN_OPERATOR')),
            ('CLIENT_PINTEREST_FEED', v('PIN_FEED')), ('PINTEREST_TOKEN_ENCRYPTION_KEY', v('PIN_ENC_KEY')),
            ('PINTEREST_APP_ID', v('PINTEREST_APP_ID')), ('PINTEREST_APP_SECRET', v('PINTEREST_APP_SECRET')),
            ('OPENROUTER_API_KEY', v('OPENROUTER_API_KEY'))]), 0o600)
        sites.append((v('PIN_DOMAIN'), v('PIN_PORT')))
        health.append(f'curl -fsS 127.0.0.1:{v("PIN_PORT")}/health >/dev/null && echo "pinterest ok" || echo "pinterest NOT healthy yet: docker logs / journalctl"')
        services.append(f'''
# Pinterest Agent (one-time)
docker build -q -t agency/pinterest-agent /srv/agency/pinterest_agent >/dev/null
mkdir -p {srv}/pinterest-data && chown -R 10001:10001 {srv}/pinterest-data
docker rm -f {slug}-pinterest {slug}-pinterest-scheduler >/dev/null 2>&1 || true
docker run -d --name {slug}-pinterest --restart unless-stopped --env-file {srv}/deploy/pinterest.env \\
  -v {srv}/deploy/pinterest:/config:ro -v {srv}/pinterest-data:/data -p 127.0.0.1:{v("PIN_PORT")}:8093 agency/pinterest-agent
docker run -d --name {slug}-pinterest-scheduler --restart unless-stopped --env-file {srv}/deploy/pinterest.env \\
  -v {srv}/deploy/pinterest:/config:ro -v {srv}/pinterest-data:/data agency/pinterest-agent \\
  python -m pinterest_agent.scheduler --connections /config/service-connections.json --interval 60
''')
    else:
        if not wordpress:
            need('SHOPIFY_ADMIN_TOKEN')
        ai = 'openai' if v('OPENAI_API_KEY') else 'offline'
        ep = json.loads((AGENTS / 'email_agent_premium' / 'examples' / 'config.json').read_text())
        tenant = ep['tenants'][0]
        tenant.update({
            'id': slug, 'name': v('CLIENT_NAME'), 'currency': v('CURRENCY') or 'USD', 'timezone': v('TIMEZONE') or 'UTC',
            'sources': ep_sources,
            'sender': v('EMAIL_FROM'), 'reply_to': v('EMAIL_REPLY_TO'), 'postal_address': v('POSTAL_ADDRESS'),
            'store_url': store,
            'unsubscribe_url': f'https://{v("EP_DOMAIN")}/v1/unsubscribe/{slug}?token={{token}}',
            'preferences_url': f'https://{v("EP_DOMAIN")}/v1/preferences/{slug}?token={{token}}',
            'reasoner': ai, 'composer': ai, 'provider': 'resend', 'live_sending': live,
            'report_recipients': [x for x in [v('EMAIL_REPLY_TO')] if x], 'approved_facts': {},
            'api_token_env': 'EP_OPERATOR', 'read_token_env': 'EP_VIEWER',
            'webhook_secret_env': 'RESEND_WEBHOOK_SECRET', 'link_secret_env': 'EMAIL_PREMIUM_LINK_SECRET'})
        ep.update({'data_dir': '/data', 'tenants': [tenant]})
        write(out / 'email-premium' / 'config.json', json.dumps(ep, indent=2) + '\n')
        write(out / 'email-premium.env', envfile([
            ('RESEND_API_KEY', v('RESEND_API_KEY')), ('RESEND_WEBHOOK_SECRET', v('RESEND_WEBHOOK_SECRET')),
            ('EP_OPERATOR', v('EP_OPERATOR')), ('EP_VIEWER', v('EP_VIEWER')), ('EP_SOURCE', v('EP_SOURCE')),
            ('EP_WORKER', v('EP_WORKER')), ('EMAIL_PREMIUM_LINK_SECRET', v('EP_LINK_SECRET')),
            ('SHOPIFY_ADMIN_TOKEN', '' if wordpress else v('SHOPIFY_ADMIN_TOKEN')), ('OPENAI_API_KEY', v('OPENAI_API_KEY'))]), 0o600)

        wa = json.loads((AGENTS / 'whatsapp_agent_premium' / 'examples' / 'config.json').read_text())
        wt = wa['tenants'][0]
        wt.update({
            'id': slug, 'name': v('CLIENT_NAME'), 'timezone': v('TIMEZONE') or 'UTC',
            'execution_route': 'MANAGED_RUNTIME', 'store_platform': 'WOOCOMMERCE' if wordpress else 'SHOPIFY', 'shopify_domain': shop,
            'sources': [{'kind': 'premium_plugin', 'options': {
                'url': wa_feed, 'token_env': 'CLIENT_FEED_TOKEN',
                'account_key': f'{v("WABA_ID")}:{v("PHONE_NUMBER_ID")}'}}],
            'whatsapp': {'provider': 'META_CLOUD_API', 'waba_id': v('WABA_ID'), 'phone_number_id': v('PHONE_NUMBER_ID')},
            'reasoner': ai})
        if wordpress:
            wt.pop('shopify_domain', None)
        wt['policy'].update({'live_sending': live, 'currency': v('CURRENCY') or wt['policy'].get('currency', 'INR'),
                             'allowed_countries': [v('COUNTRY') or 'IN'], 'blocked_countries': []})
        wa.update({'database': 'sqlite', 'database_path': '/app/var/premium.sqlite3', 'output_dir': '/app/var/reports', 'tenants': [wt]})
        write(out / 'wa-premium' / 'production.json', json.dumps(wa, indent=2) + '\n')
        write(out / 'wa-premium.env', envfile([
            ('META_ACCESS_TOKEN', v('WA_TOKEN')), ('META_APP_SECRET', v('META_APP_SECRET')),
            ('META_VERIFY_TOKEN', v('META_VERIFY_TOKEN')), ('OPENAI_API_KEY', v('OPENAI_API_KEY')),
            ('SHOPIFY_ADMIN_TOKEN', '' if wordpress else v('SHOPIFY_ADMIN_TOKEN')), ('CLIENT_FEED_TOKEN', v('WAP_FEED')),
            ('PREMIUM_API_TOKEN', v('WAP_VIEWER')), ('PREMIUM_OPERATOR_TOKEN', v('WAP_OPERATOR'))]), 0o600)

        pp = json.loads((AGENTS / 'pinterest_agent_premium' / 'examples' / 'config.json').read_text())
        pp.update({
            'tenant_id': slug, 'brand_name': v('CLIENT_NAME'), 'snapshot_path': 'merchant_snapshot.json',
            'database_path': f'{srv}/pin-premium-data/pinterest.sqlite3',
            'report_directory': f'{srv}/pin-premium-data/reports',
            'allowed_product_hosts': [host], 'allowed_image_hosts': image_hosts,
            'source_provider': 'boilerplate_http',
            'source_options': {'snapshot_url': pp_feed,
                               'feed_token_environment': 'CLIENT_PINTEREST_FEED'}})
        write(out / 'pin-premium' / 'config.json', json.dumps(pp, indent=2) + '\n')
        write(out / 'pin-premium' / 'service-connections.json', json.dumps({'tenants': [{
            'tenant_id': slug, 'configuration_path': 'config.json', 'state_directory': f'{srv}/pin-premium-data/api',
            'viewer_token_environment': 'PINTEREST_PREMIUM_VIEWER_TOKEN',
            'operator_token_environment': 'PINTEREST_PREMIUM_OPERATOR_TOKEN'}]}, indent=2) + '\n')
        write(out / 'pin-premium.env', envfile([
            ('PINTEREST_PREMIUM_VIEWER_TOKEN', v('PP_VIEWER')), ('PINTEREST_PREMIUM_OPERATOR_TOKEN', v('PP_OPERATOR')),
            ('CLIENT_PINTEREST_FEED', v('PP_FEED')), ('PINTEREST_ACCESS_TOKEN', v('PINTEREST_ACCESS_TOKEN')),
            ('OPENROUTER_API_KEY', v('OPENROUTER_API_KEY'))]), 0o600)

        sites += [(v('EP_DOMAIN'), v('EP_PORT')), (v('WAP_DOMAIN'), v('WAP_PORT')), (v('PP_DOMAIN'), v('PP_PORT'))]
        health += [f'curl -fsS 127.0.0.1:{v("EP_PORT")}/healthz >/dev/null && echo "email premium ok" || echo "email premium NOT healthy yet: docker logs / journalctl"',
                   f'curl -fsS 127.0.0.1:{v("WAP_PORT")}/health >/dev/null && echo "whatsapp premium ok" || echo "whatsapp premium NOT healthy yet: docker logs / journalctl"',
                   f'curl -fsS 127.0.0.1:{v("PP_PORT")}/health >/dev/null && echo "pinterest premium ok" || echo "pinterest premium NOT healthy yet: docker logs / journalctl"']
        ex_ep = f'docker exec {slug}-email-premium /app/.venv/bin/email-premium --config /config/config.json --tenant all'
        ex_wa = f'docker exec {slug}-wa-premium whatsapp-premium --config /app/config/production.json'
        ex_pp = f'cd /srv/agency/pinterest_agent_premium && set -a && . {srv}/deploy/pin-premium.env && set +a && /root/.local/bin/uv run --frozen pinterest-premium --config {srv}/deploy/pin-premium/config.json'
        log = f'>> /var/log/{slug}-premium.log 2>&1'
        cron = '\n'.join([
            'SHELL=/bin/bash',
            f'*/15 * * * * root {ex_ep} worker --limit 100 {log}',
            f'10 * * * *   root {ex_ep} journeys --draft --limit 25 {log}',
            f'0 3 * * *    root {ex_ep} run daily {log}',
            f'0 4 * * 1    root {ex_ep} run weekly --email-report {log}',
            f'0 5 1 * *    root {ex_ep} run monthly {log}',
            f'30 3 * * *   root {ex_wa} review --cadence daily {log}',
            f'0 4 * * 1    root {ex_wa} review --cadence weekly {log}',
            f'30 4 1 * *   root {ex_wa} review --cadence monthly {log}',
            f'*/10 * * * * root {ex_wa} dispatch --limit 100 {log}',
            f'*/15 * * * * root {ex_wa} reconcile {log}',
            f'0 5 * * *    root {ex_wa} cleanup {log}',
            f'15 6 * * *   root {ex_pp} review --cadence daily {log}',
            f'20 6 * * 1   root {ex_pp} review --cadence weekly {log}',
            f'25 6 1 * *   root {ex_pp} review --cadence monthly {log}',
            f'*/15 * * * * root {ex_pp} worker --limit 20 {log}',
        ]) + '\n'
        write(out / 'premium.cron', cron)
        services.append(f'''
# Email Premium
docker build -q -t agency/email-premium /srv/agency/email_agent_premium >/dev/null
mkdir -p {srv}/email-premium-data && chown -R 10001:10001 {srv}/email-premium-data
docker rm -f {slug}-email-premium >/dev/null 2>&1 || true
docker run -d --name {slug}-email-premium --restart unless-stopped --env-file {srv}/deploy/email-premium.env \\
  -v {srv}/deploy/email-premium/config.json:/config/config.json:ro -v {srv}/email-premium-data:/data \\
  -p 127.0.0.1:{v("EP_PORT")}:8787 agency/email-premium

# WhatsApp Premium
docker build -q -t agency/wa-premium /srv/agency/whatsapp_agent_premium >/dev/null
mkdir -p {srv}/wa-premium-var
docker rm -f {slug}-wa-premium >/dev/null 2>&1 || true
docker run -d --name {slug}-wa-premium --restart unless-stopped --env-file {srv}/deploy/wa-premium.env \\
  -v {srv}/deploy/wa-premium/production.json:/app/config/production.json:ro -v {srv}/wa-premium-var:/app/var \\
  -p 127.0.0.1:{v("WAP_PORT")}:8080 agency/wa-premium

# Pinterest Premium (no Dockerfile: uv + systemd)
[ -x /root/.local/bin/uv ] || curl -LsSf https://astral.sh/uv/install.sh | sh
(cd /srv/agency/pinterest_agent_premium && /root/.local/bin/uv sync --frozen)
mkdir -p {srv}/pin-premium-data/reports {srv}/pin-premium-data/api
cat > /etc/systemd/system/{slug}-pin-premium.service <<UNIT
[Unit]
Description={slug} Pinterest Premium API
After=network-online.target
[Service]
WorkingDirectory=/srv/agency/pinterest_agent_premium
EnvironmentFile={srv}/deploy/pin-premium.env
ExecStart=/root/.local/bin/uv run --frozen pinterest-premium-api --connections {srv}/deploy/pin-premium/service-connections.json --port {v("PP_PORT")}
Restart=always
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable {slug}-pin-premium >/dev/null 2>&1 && systemctl restart {slug}-pin-premium
install -m 644 {srv}/deploy/premium.cron /etc/cron.d/{slug}-premium
''')

    return sites, health, services


def base_setup(srv, extra=''):
    """The first lines of every deploy.sh: Docker, Caddy, firewall, the Caddy sites folder."""
    return f'''set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
echo "▸ Base packages (first run only)"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
if ! command -v caddy >/dev/null; then
  apt-get update -qq && apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https curl gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy
fi
{extra}command -v ufw >/dev/null || apt-get install -y -qq ufw
ufw allow OpenSSH >/dev/null && ufw allow 80/tcp >/dev/null && ufw allow 443/tcp >/dev/null && ufw --force enable >/dev/null
mkdir -p /etc/caddy/sites
grep -qs 'import /etc/caddy/sites/\\*.caddy' /etc/caddy/Caddyfile || printf 'import /etc/caddy/sites/*.caddy\\n' > /etc/caddy/Caddyfile
chmod 600 {srv}/deploy/*.env
'''


def deploy(out_dir):
    if v('PLATFORM', 'shopify') == 'wordpress':
        return deploy_wordpress(out_dir)
    return deploy_shopify(out_dir)


def deploy_shopify(out_dir):
    out = Path(out_dir)
    need('SLUG', 'SHOP', 'STORE_DOMAIN', 'APP_DOMAIN', 'TIER')
    slug, shop, tier = v('SLUG'), v('SHOP'), v('TIER')
    app = 'https://' + v('APP_DOMAIN')
    store = 'https://' + v('STORE_DOMAIN')
    srv = f'/srv/{slug}'
    premium = tier == 'premium'

    # Shared secrets between the admin app, the scheduler and the agent services.
    admin = [
        ('NODE_ENV', 'production'), ('PORT', '3000'),
        ('SHOPIFY_API_KEY', v('SHOPIFY_API_KEY')), ('SHOPIFY_API_SECRET', v('SHOPIFY_API_SECRET')),
        ('SHOPIFY_APP_URL', app), ('SCOPES', v('SCOPES')),
        ('DATABASE_URL', 'file:/data/admin.sqlite'),
        ('AGENCY_SETTINGS_ENCRYPTION_KEY', v('SETTINGS_KEY')),
        # Scheduler auth through the env fallbacks (no secret to copy from the admin UI).
        ('EMAIL_AUTOMATION_SHOP', shop), ('EMAIL_AUTOMATION_WORKER_SECRET', v('SCHEDULER_SECRET')),
        ('WHATSAPP_SHOP', shop), ('WHATSAPP_WORKER_SECRET', v('SCHEDULER_SECRET')),
        ('EMAIL_AUTOMATION_BRIDGE_SECRET', v('BRIDGE_SECRET')),
    ]
    if not premium:
        admin += [
            ('RESEND_API_KEY', v('RESEND_API_KEY')), ('EMAIL_AUTOMATION_FROM', v('EMAIL_FROM')),
            ('EMAIL_AUTOMATION_STORE_NAME', v('CLIENT_NAME')), ('EMAIL_AUTOMATION_STORE_URL', store),
            ('EMAIL_AUTOMATION_POSTAL_ADDRESS', v('POSTAL_ADDRESS')),
            ('EMAIL_AUTOMATION_WEBHOOK_SECRET', v('RESEND_WEBHOOK_SECRET')),
            ('EMAIL_AUTOMATION_STORE_CURRENCY', v('CURRENCY')), ('EMAIL_AUTOMATION_TIMEZONE', v('TIMEZONE')),
            ('PINTEREST_AGENT_CONNECTIONS_JSON', json.dumps({shop: {'launch': {
                'base_url': 'https://' + v('PIN_DOMAIN'), 'tenant_id': slug,
                'viewer_token_env': 'PIN_VIEWER', 'operator_token_env': 'PIN_OPERATOR',
                'feed_token_env': 'PIN_FEED', 'worker_token_env': 'PIN_WORKER'}}}, separators=(',', ':'))),
            ('PIN_VIEWER', v('PIN_VIEWER')), ('PIN_OPERATOR', v('PIN_OPERATOR')),
            ('PIN_FEED', v('PIN_FEED')), ('PIN_WORKER', v('PIN_WORKER')),
        ]
    else:
        admin += [
            ('EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON', json.dumps({shop: {
                'tenant_id': slug, 'base_url': 'https://' + v('EP_DOMAIN') + '/',
                'api_token_env': 'EP_OPERATOR', 'read_token_env': 'EP_VIEWER',
                'snapshot_token_env': 'EP_SOURCE', 'worker_token_env': 'EP_WORKER',
                'ledger_complete': False, 'tracking_state': 'unknown'}}, separators=(',', ':'))),
            ('EP_OPERATOR', v('EP_OPERATOR')), ('EP_VIEWER', v('EP_VIEWER')),
            ('EP_SOURCE', v('EP_SOURCE')), ('EP_WORKER', v('EP_WORKER')),
            ('WHATSAPP_PREMIUM_API_URL', 'https://' + v('WAP_DOMAIN')), ('WHATSAPP_PREMIUM_SHOP', shop),
            ('WHATSAPP_PREMIUM_TENANT_ID', slug), ('WHATSAPP_PREMIUM_VIEWER_TOKEN', v('WAP_VIEWER')),
            ('WHATSAPP_PREMIUM_OPERATOR_TOKEN', v('WAP_OPERATOR')), ('WHATSAPP_PREMIUM_FEED_TOKEN', v('WAP_FEED')),
            ('PINTEREST_AGENT_CONNECTIONS_JSON', json.dumps({shop: {'premium': {
                'base_url': 'https://' + v('PP_DOMAIN'), 'tenant_id': slug,
                'viewer_token_env': 'PP_VIEWER', 'operator_token_env': 'PP_OPERATOR',
                'feed_token_env': 'PP_FEED', 'worker_token_env': 'PP_WORKER'}}}, separators=(',', ':'))),
            ('PP_VIEWER', v('PP_VIEWER')), ('PP_OPERATOR', v('PP_OPERATOR')),
            ('PP_FEED', v('PP_FEED')), ('PP_WORKER', v('PP_WORKER')),
        ]
    write(out / 'admin.env', envfile(admin), 0o600)
    write(out / 'scheduler.env', envfile([('AGENCY_APP_URL', app), ('AGENCY_SHOP', shop),
                                          ('AGENCY_SCHEDULER_SECRET', v('SCHEDULER_SECRET'))]), 0o600)

    sites = [(v('APP_DOMAIN'), v('ADMIN_PORT'))]
    health = [f'echo "admin app HTTP $(curl -s -o /dev/null -w %{{http_code}} 127.0.0.1:{v("ADMIN_PORT")}/)"']
    more_sites, more_health, services = agent_bundle(out, wordpress=False)
    sites += more_sites
    health += more_health

    caddy = '\n'.join(f'{domain} {{\n  reverse_proxy 127.0.0.1:{port}\n}}' for domain, port in sites) + '\n'
    write(out / 'site.caddy', caddy)

    script = f'''#!/usr/bin/env bash
# Generated by `agency server` for {slug}. Runs on the VPS as root. Safe to re-run.
{base_setup(srv, 'command -v sqlite3 >/dev/null || apt-get install -y -qq sqlite3' + chr(10))}
echo "▸ Admin app (all {tier} plugins)"
cd {srv}/app && docker build -q -f apps/admin/Dockerfile -t {slug}-admin . >/dev/null
mkdir -p {srv}/admin-data && chown 1000:1000 {srv}/admin-data
docker rm -f {slug}-admin >/dev/null 2>&1 || true
docker run -d --name {slug}-admin --restart unless-stopped --env-file {srv}/deploy/admin.env \\
  -v {srv}/admin-data:/data -p 127.0.0.1:{v("ADMIN_PORT")}:3000 {slug}-admin

echo "▸ Agent services"
{''.join(services)}
echo "▸ Scheduler"
docker rm -f {slug}-scheduler >/dev/null 2>&1 || true
docker run -d --name {slug}-scheduler --restart unless-stopped --env-file {srv}/deploy/scheduler.env \\
  -v {srv}/app/scripts:/s:ro node:24-slim node /s/agency-scheduler.mjs --loop

echo "▸ Nightly database backup (14 days)"
cat > /etc/cron.d/{slug}-backup <<'CRON'
0 2 * * * root sqlite3 {srv}/admin-data/admin.sqlite ".backup {srv}/admin-data/backup-$(date +\\%F).sqlite" && find {srv}/admin-data -name "backup-*.sqlite" -mtime +14 -delete
CRON

echo "▸ HTTPS (Caddy gets the certificates)"
install -m 644 {srv}/deploy/site.caddy /etc/caddy/sites/{slug}.caddy
caddy validate --config /etc/caddy/Caddyfile >/dev/null && systemctl reload caddy

echo "▸ Health"
sleep 8
{chr(10).join(health)}
docker ps --format '{{{{.Names}}}}\\t{{{{.Status}}}}' | grep '^{slug}-' || true
'''
    write(out / 'deploy.sh', script, 0o755)
    print(f'wrote the VPS bundle to {out}')


# ── WordPress VPS bundle ─────────────────────────────────────────────────────
# One client per VPS: MariaDB + the project's WordPress image (infrastructure/docker/wordpress) behind Caddy,
# at https://preview.<domain> with a password until `agency live` moves it to https://<domain>.
# The agents always talk to https://<domain>: they are connected after launch (guide: Switching on the assistants).

WP_SALTS = ['AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY',
            'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT']
# Made once by `agency server` into .env.client.generated. VPS_ prefix: never mistaken for the local site's own values.
WP_SECRETS = ['VPS_DB_PASSWORD', 'VPS_DB_ROOT_PASSWORD', 'VPS_WP_ADMIN_PASSWORD', 'VPS_PREVIEW_PASSWORD'] + ['VPS_WP_' + s for s in WP_SALTS]
PREVIEW_HASH = '@@PREVIEW_HASH@@'   # replaced on the VPS by `caddy hash-password` (bcrypt), so no hash tool is needed here


def wp_domains():
    store = v('STORE_DOMAIN')
    return store, v('PREVIEW_DOMAIN') or f'preview.{store}'


def wp_launched():
    return v('WP_LAUNCHED').lower() in ('yes', 'true', '1')


def wp_settings(wordpress_url):
    """AGENCY_<MODULE>_<KEY> overrides read by agency_setting() and the Agency Agents settings store, so nothing the
    client config already holds is typed again in WordPress admin (a value saved in Agency Agents → Setup wins)."""
    slug = v('SLUG')
    name, address = parseaddr(v('EMAIL_FROM'))
    pairs = [
        ('AGENCY_AGENTS_ENCRYPTION_KEY', v('SETTINGS_KEY')),
        ('AGENCY_MARKETING_DATA_RESEND_API_KEY', v('RESEND_API_KEY')),
        ('AGENCY_MARKETING_DATA_WEBHOOK_SECRET', v('RESEND_WEBHOOK_SECRET')),
        ('AGENCY_EMAIL_AUTOMATION_FROM_ADDRESS', address), ('AGENCY_EMAIL_AUTOMATION_FROM_NAME', name),
        ('AGENCY_EMAIL_AUTOMATION_REPLY_TO', v('EMAIL_REPLY_TO')),
        ('AGENCY_EMAIL_AUTOMATION_STORE_NAME', v('CLIENT_NAME')), ('AGENCY_EMAIL_AUTOMATION_STORE_URL', wordpress_url),
        ('AGENCY_EMAIL_AUTOMATION_POSTAL_ADDRESS', v('POSTAL_ADDRESS')), ('AGENCY_EMAIL_AUTOMATION_TIMEZONE', v('TIMEZONE')),
    ]
    if v('TIER') != 'premium':
        pairs += [
            ('AGENCY_PINTEREST_AGENT_SERVICE_URL', 'https://' + v('PIN_DOMAIN')), ('AGENCY_PINTEREST_AGENT_TENANT_ID', slug),
            ('AGENCY_PINTEREST_AGENT_VIEWER_TOKEN', v('PIN_VIEWER')), ('AGENCY_PINTEREST_AGENT_OPERATOR_TOKEN', v('PIN_OPERATOR')),
            ('AGENCY_PINTEREST_AGENT_FEED_TOKEN', v('PIN_FEED')), ('AGENCY_PINTEREST_AGENT_PINTEREST_APP_ID', v('PINTEREST_APP_ID')),
        ]
    else:
        pairs += [
            ('AGENCY_EMAIL_AGENT_PREMIUM_ENABLED', 'true'),
            ('AGENCY_EMAIL_AGENT_PREMIUM_SERVICE_URL', 'https://' + v('EP_DOMAIN')), ('AGENCY_EMAIL_AGENT_PREMIUM_TENANT_ID', slug),
            ('AGENCY_EMAIL_AGENT_PREMIUM_OPERATOR_TOKEN', v('EP_OPERATOR')), ('AGENCY_EMAIL_AGENT_PREMIUM_SNAPSHOT_TOKEN', v('EP_SOURCE')),
            ('AGENCY_WHATSAPP_AGENT_PREMIUM_API_URL', 'https://' + v('WAP_DOMAIN')), ('AGENCY_WHATSAPP_AGENT_PREMIUM_TENANT_ID', slug),
            ('AGENCY_WHATSAPP_AGENT_PREMIUM_VIEWER_TOKEN', v('WAP_VIEWER')), ('AGENCY_WHATSAPP_AGENT_PREMIUM_OPERATOR_TOKEN', v('WAP_OPERATOR')),
            ('AGENCY_WHATSAPP_AGENT_PREMIUM_FEED_TOKEN', v('WAP_FEED')),
            ('AGENCY_PINTEREST_AGENT_PREMIUM_SERVICE_URL', 'https://' + v('PP_DOMAIN')), ('AGENCY_PINTEREST_AGENT_PREMIUM_TENANT_ID', slug),
            ('AGENCY_PINTEREST_AGENT_PREMIUM_VIEWER_TOKEN', v('PP_VIEWER')), ('AGENCY_PINTEREST_AGENT_PREMIUM_OPERATOR_TOKEN', v('PP_OPERATOR')),
            ('AGENCY_PINTEREST_AGENT_PREMIUM_FEED_TOKEN', v('PP_FEED')),
        ]
    return pairs


def deploy_wordpress(out_dir):
    out = Path(out_dir)
    need('SLUG', 'STORE_DOMAIN', 'TIER', 'ADMIN_PORT', 'SETTINGS_KEY', *WP_SECRETS)
    slug, port = v('SLUG'), v('ADMIN_PORT')
    srv = f'/srv/{slug}'
    store, preview = wp_domains()
    launched = wp_launched()
    home = f'https://{store}' if launched else f'https://{preview}'

    write(out / 'db.env', envfile([
        ('MARIADB_DATABASE', 'wordpress'), ('MARIADB_USER', 'wordpress'),
        ('MARIADB_PASSWORD', v('VPS_DB_PASSWORD')), ('MARIADB_ROOT_PASSWORD', v('VPS_DB_ROOT_PASSWORD'))]), 0o600)
    write(out / 'wp.env', envfile([
        ('DB_NAME', 'wordpress'), ('DB_USER', 'wordpress'), ('DB_PASSWORD', v('VPS_DB_PASSWORD')), ('DB_HOST', 'db'),
        ('WP_ENV', 'production'), ('WP_HOME', home), ('WP_SITEURL', home + '/wp'), ('WP_DEBUG', 'false'),
        ('DISALLOW_FILE_EDIT', 'true'), ('DISALLOW_FILE_MODS', 'true'), ('DISABLE_WP_CRON', 'true'),
        *[(s, v('VPS_WP_' + s)) for s in WP_SALTS],
        *wp_settings(f'https://{store}')]), 0o600)
    # Only the VPS scripts read these: the first admin login and the preview password.
    write(out / 'install.env', envfile([('WP_ADMIN_PASSWORD', v('VPS_WP_ADMIN_PASSWORD')),
                                        ('PREVIEW_PASSWORD', v('VPS_PREVIEW_PASSWORD'))]), 0o600)

    write(out / 'compose.yaml', f'''# Generated by `agency server` for {slug}: production WordPress, no dev services.
# Paths are relative to this folder ({srv}/deploy); the code is in {srv}/app.
name: {slug}

services:
  db:
    image: mariadb:10.11
    restart: unless-stopped
    env_file: [db.env]
    command:
      - --character-set-server=utf8mb4
      - --collation-server=utf8mb4_unicode_ci
    volumes:
      - db:/var/lib/mysql
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 5s
      timeout: 5s
      retries: 30

  wordpress:
    build:
      context: ../app
      dockerfile: infrastructure/docker/wordpress/Dockerfile
    image: {slug}-wordpress
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    env_file: [wp.env]
    environment:
      APACHE_DOCUMENT_ROOT: /var/www/html/web
    ports:
      - "127.0.0.1:{port}:80"
    volumes:
      - ../app/wordpress/site:/var/www/html
      - ../app/wordpress/themes/agency-block-theme:/var/www/html/web/app/themes/agency-block-theme:ro
      # Uploads persist on the VPS: the code sync skips this folder and the nightly backup archives it.
      - ../app/wordpress/site/web/app/uploads:/var/www/html/web/app/uploads
      # Read-only copy of the project for the starter-content script (infrastructure/scripts/seed-content.sh).
      - ../app:/workspace:ro
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://localhost/wp-json/agency/v1/health || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 10
      start_period: 40s

volumes:
  db:
''')

    sites, health, services = agent_bundle(out, wordpress=True)
    if launched:
        caddy = (f'{store} {{\n  encode zstd gzip\n  reverse_proxy 127.0.0.1:{port}\n}}\n'
                 f'www.{store}, {preview} {{\n  redir https://{store}{{uri}} permanent\n}}\n')
    else:
        caddy = (f'{preview} {{\n  encode zstd gzip\n  basic_auth {{\n    preview {PREVIEW_HASH}\n  }}\n'
                 f'  reverse_proxy 127.0.0.1:{port}\n}}\n')
    caddy += ''.join(f'{domain} {{\n  reverse_proxy 127.0.0.1:{p}\n}}\n' for domain, p in sites)
    write(out / 'site.caddy', caddy)

    compose = f'docker compose -f {srv}/deploy/compose.yaml'
    has_backup = not v('CLIENT_DIR') or Path(v('CLIENT_DIR'), 'infrastructure', 'scripts', 'backup.sh').exists()
    if has_backup:
        backup = (f'cd {srv}/app && COMPOSE_FILE={srv}/deploy/compose.yaml BACKUP_DIR={srv}/backups '
                  f'bash infrastructure/scripts/backup.sh')
    else:
        backup = (f'{compose} exec -T wordpress wp --allow-root db export - --add-drop-table | gzip > {srv}/backups/db-$(date +\\%Y\\%m\\%d).sql.gz '
                  f'&& tar -czf {srv}/backups/uploads-$(date +\\%Y\\%m\\%d).tar.gz -C {srv}/app/wordpress/site/web/app uploads')
    write(out / 'wordpress.cron', f'''# Generated by `agency server` for {slug}. Installed as /etc/cron.d/{slug}-wordpress.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# WP-Cron runs from here (DISABLE_WP_CRON=true), not from page visits.
*/5 * * * * root {compose} exec -T wordpress wp --allow-root cron event run --due-now --quiet >> /var/log/{slug}-wp-cron.log 2>&1
# Nightly database + uploads backup, 14 days kept in {srv}/backups. Copy it off the server too
# (guide: After launch → Backups), e.g. from the agency Mac: rsync -az root@<vps>:{srv}/backups/ <backup folder>/
0 2 * * * root {backup} >> /var/log/{slug}-backup.log 2>&1; find {srv}/backups -name '*.gz' -mtime +14 -delete
''')

    # Shared by deploy.sh and launch.sh.
    helpers = f'''C="{compose}"
WP="$C exec -T wordpress wp --allow-root"
set -a; . {srv}/deploy/install.env; set +a
wait_db() {{ for _ in $(seq 1 60); do $C exec -T db healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1 && return 0; sleep 2; done; echo "database did not start: $C logs db" >&2; return 1; }}
wait_wp() {{ for _ in $(seq 1 60); do $WP core version >/dev/null 2>&1 && return 0; sleep 2; done; echo "WordPress did not start: $C logs wordpress" >&2; return 1; }}
install_site() {{  # the Caddy site, with the preview password hashed here (bcrypt) when the file asks for it
  local hash=""
  grep -q '{PREVIEW_HASH}' {srv}/deploy/site.caddy && hash="$(caddy hash-password --plaintext "$PREVIEW_PASSWORD")"
  sed "s|{PREVIEW_HASH}|$hash|" {srv}/deploy/site.caddy > /etc/caddy/sites/{slug}.caddy
  chmod 644 /etc/caddy/sites/{slug}.caddy
  caddy validate --config /etc/caddy/Caddyfile >/dev/null && systemctl reload caddy
}}
health() {{ curl -fsS -o /dev/null -H "Host: $1" -H 'X-Forwarded-Proto: https' 127.0.0.1:{port}/wp-json/agency/v1/health && echo "wordpress ok ($1)" || echo "wordpress NOT healthy yet: $C logs wordpress"; }}
'''
    site = f'{srv}/app/wordpress/site'
    plugins = ('$C exec -T wordpress php -r \'$m = json_decode(file_get_contents("agency.generated.json"), true); '
               'foreach (($m["dependencies"]["plugins"] ?? []) as $p) echo $p[0], "\\n"; '
               'foreach (($m["modules"] ?? []) as $x) if (($x["type"] ?? "") === "plugin") echo $x["id"], "\\n";\'')
    title, email = shlex.quote(v('CLIENT_NAME')), shlex.quote(parseaddr(v('EMAIL_REPLY_TO') or v('EMAIL_FROM'))[1] or f'admin@{store}')
    script = f'''#!/usr/bin/env bash
# Generated by `agency server` for {slug} (WordPress). Runs on the VPS as root. Safe to re-run.
{base_setup(srv)}{helpers}
echo "▸ WordPress: MariaDB + the project's WordPress image"
mkdir -p {site}/web/app/uploads {site}/web/app/cache {srv}/backups
chown -R 33:33 {site}/web/app/uploads {site}/web/app/cache
$C build -q wordpress
$C up -d db && wait_db
$C run --rm --no-deps -T wordpress composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --quiet
$C up -d --remove-orphans && wait_wp
if ! $WP core is-installed >/dev/null 2>&1; then
  echo "▸ First install at {home} (admin user: agency; password: VPS_WP_ADMIN_PASSWORD in the client's .env.client.generated)"
  $WP core install --url='{home}' --title={title} --admin_user=agency --admin_password="$WP_ADMIN_PASSWORD" --admin_email={email} --skip-email
  $WP theme activate agency-block-theme
  for p in $({plugins}); do
    $WP plugin is-installed "$p" >/dev/null 2>&1 || $WP plugin install "$p"
    $WP plugin activate "$p"
  done
  $WP option update permalink_structure '/%postname%/'
  $WP option update timezone_string {shlex.quote(v('TIMEZONE') or 'UTC')} || true
  $WP option update blog_public 0
  (cd {srv}/app && COMPOSE_FILE={srv}/deploy/compose.yaml bash infrastructure/scripts/seed-content.sh) || echo "  ! starter pages not seeded: run infrastructure/scripts/seed-content.sh by hand"
fi
$WP rewrite flush --hard >/dev/null
$WP cache flush >/dev/null

echo "▸ Agent services"
{''.join(services)}
echo "▸ Real cron for WP-Cron (every 5 min) and the nightly backup"
install -m 644 {srv}/deploy/wordpress.cron /etc/cron.d/{slug}-wordpress

echo "▸ HTTPS (Caddy gets the certificates)"
install_site

echo "▸ Health"
sleep 5
health {store if launched else preview}
{chr(10).join(health)}
docker ps --format '{{{{.Names}}}}\\t{{{{.Status}}}}' | grep '^{slug}-' || true
'''
    write(out / 'deploy.sh', script, 0o755)

    launch = f'''#!/usr/bin/env bash
# Generated for {slug}: moves WordPress from https://{preview} to https://{store}. Run by `agency live`.
#   bash launch.sh --dry-run   only shows what the search-replace would change
set -euo pipefail
{helpers}
OLD='https://{preview}'; NEW='https://{store}'
if [ "${{1:-}}" = --dry-run ]; then
  $WP search-replace "$OLD" "$NEW" --all-tables --precise --dry-run --report-changed-only
  exit 0
fi
grep -q '^WP_HOME=https://{store}$' {srv}/deploy/wp.env || {{ echo "wp.env still points at the preview: re-run agency live" >&2; exit 1; }}

echo "▸ Database backup before the switch"
mkdir -p {srv}/backups
$C exec -T wordpress wp --allow-root db export - --add-drop-table | gzip > "{srv}/backups/pre-launch-$(date +%Y%m%d-%H%M%S).sql.gz"
ls -1t {srv}/backups/pre-launch-*.sql.gz | head -1

echo "▸ Replace the preview address in the database"
$WP search-replace "$OLD" "$NEW" --all-tables --precise --report-changed-only
# Block markup and JSON keep URLs with escaped slashes.
$WP search-replace 'https:\\/\\/{preview}' 'https:\\/\\/{store}' --all-tables --precise --report-changed-only

echo "▸ WordPress on the real address (WP_HOME, WP_SITEURL), open to search engines"
$C up -d wordpress && wait_wp
$WP option update blog_public 1
$WP rewrite flush --hard >/dev/null
$WP cache flush >/dev/null
$WP transient delete --all >/dev/null || true

echo "▸ HTTPS for {store} (the preview address now redirects; no password)"
install_site

echo "▸ Health"
sleep 3
health {store}
'''
    write(out / 'launch.sh', launch, 0o755)
    print(f'wrote the WordPress VPS bundle to {out} ({"live at " + store if launched else "preview at " + preview})')


# ── DNS ──────────────────────────────────────────────────────────────────────

def zone(kind, out_file):
    """kind vps: the VPS records made by `agency server` (Shopify: app + agents; WordPress: preview + agents).
    kind shopify: the domain on Shopify. kind wordpress: launch day, the domain and www on the VPS."""
    wordpress = v('PLATFORM', 'shopify') == 'wordpress'
    zone_name = v('DNS_ZONE') or v('STORE_DOMAIN')

    def name_in(zone_domain, d):
        if d == zone_domain:
            return '@'
        if d.endswith('.' + zone_domain):
            return d[: -len(zone_domain) - 1]
        return None

    records = []
    if kind == 'vps':
        agents = [v('PIN_DOMAIN')] if v('TIER') != 'premium' else [v('EP_DOMAIN'), v('WAP_DOMAIN'), v('PP_DOMAIN')]
        domains = ([wp_domains()[1]] if wordpress else [v('APP_DOMAIN')]) + agents
        for d in domains:
            name = name_in(zone_name, d)
            if name is None and wordpress:
                print(f'  ! {d} is not inside the DNS zone {zone_name}: add  A {d} → {v("VPS_IP")}  at its DNS host')
                continue
            if name is None:
                sys.exit(f'{d} is not inside the DNS zone {zone_name}; set DNS_ZONE or add the record by hand')
            records.append({'name': name, 'type': 'A', 'ttl': 300, 'records': [{'content': v('VPS_IP')}]})
    elif kind == 'wordpress':
        store = v('STORE_DOMAIN')
        records = [
            {'name': '@', 'type': 'A', 'ttl': 300, 'records': [{'content': v('VPS_IP')}]},
            {'name': 'www', 'type': 'CNAME', 'ttl': 300, 'records': [{'content': store + '.'}]},
        ]
    else:
        records = [
            {'name': '@', 'type': 'A', 'ttl': 300, 'records': [{'content': '23.227.38.65'}]},
            {'name': '@', 'type': 'AAAA', 'ttl': 300, 'records': [{'content': '2620:0127:f00f:5::'}]},
            {'name': 'www', 'type': 'CNAME', 'ttl': 300, 'records': [{'content': 'shops.myshopify.com.'}]},
            {'name': 'checkout', 'type': 'CNAME', 'ttl': 300, 'records': [{'content': 'shops.myshopify.com.'}]},
        ]
    write(out_file, json.dumps(records, indent=2) + '\n')
    for r in records:
        print(f'  {r["type"]:5} {r["name"]:12} → {r["records"][0]["content"]}')


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    cmd = sys.argv[1]
    if cmd == 'inputs':
        inputs(sys.argv[2])
    elif cmd == 'deploy':
        deploy(sys.argv[2])
    elif cmd == 'zone':
        zone(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
