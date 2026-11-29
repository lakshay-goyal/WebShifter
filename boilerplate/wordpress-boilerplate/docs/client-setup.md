# Client setup: Agency Agents

The client sets up the email, WhatsApp and Pinterest agents in their own WordPress admin. Nothing has to be placed in
`wp-config.php` or the environment. Constants and environment variables are optional agency defaults that pre-fill
fields; a value saved in the admin always wins (see [Settings precedence](#settings-precedence)).

Module source and the plugin build are described in [modules/agency-agents/README.md](../modules/agency-agents/README.md).

## 1. Install

Pick one:

- **Plugin (client-installable).** The agency builds `dist/agency-agents-<version>.zip` with
  `bun bin/agency.mjs package-agents --zip` (also `bun run agents:package`). The client uploads it in
  **Plugins → Add New → Upload Plugin** and activates it. Requires WordPress 6.5+ and PHP 8.1+. The plugin bundles
  the engines (`marketing-data`, `whatsapp-engine`, `pinterest-engine`) plus exactly one agent tier: the tier the
  client composition selects, otherwise `--tier one-time` (default: `email-automation`, `whatsapp-automation`,
  `pinterest-agent`) or `--tier premium` (`email-agent-premium`, `whatsapp-agent-premium`,
  `pinterest-agent-premium`). Pinterest modules load only when WooCommerce is active.
- **Agency composition (mu-plugins).** Add `agency-agents` and one tier's channel modules to `modules` in
  `agency.config.json` (optionally `"tier": "one-time"` or `"tier": "premium"`) and run `bun run agency sync`.
  Engines are added through `requires`; a composition with both one-time and premium agent modules fails. There are no activation hooks in this mode; schema
  migrations run on the first request after a version change.

Do not run both. If the mu modules are already loaded, the plugin refuses to load and shows an admin notice. To
switch, follow [Migrating from mu-plugins to the plugin](#migrating-from-mu-plugins-to-the-plugin).

## 2. Agency Agents → Setup

Top-level menu **Agency Agents** (capability `manage_options`). Each step shows a live checklist. Every form uses a
nonce and a capability check.

Secrets are never echoed back. A stored secret shows as `set • last 4` (for example `set • a1b2`); use **Replace** to
enter a new value or **Clear** to remove it. A secret supplied by a constant or environment variable shows as an
agency default.

### Email

| Field | Notes |
| --- | --- |
| Run email automation on this site | Off by default. Published packages still need explicit activation in the email editor. |
| Resend API key | `re_...`. Stored encrypted. |
| Resend webhook signing secret | Create a webhook in Resend pointing at `https://<site>/wp-json/agency-marketing/v1/receipts` and paste its signing secret. |
| From name, from address, reply-to | Sender identity. Precedence: Setup, then the published package's delivery settings, then the agency default. |
| Store name, store URL | Default to the site title and home URL. |
| Postal address | Shown in every marketing email. Required before commercial sends. |
| Email preferences page URL | Page where customers manage subscriptions. |
| Store timezone | Defaults to the site timezone. Used for quiet hours, dates and daily scans. |
| Global cap N / D | At most N marketing emails per customer in D days for workflows that respect the global cap. 0 disables. Over-cap sends are deferred. |
| Quiet hours start / end | `HH:MM` in the store timezone. Commercial sends inside the window are deferred to its end. |
| Cart/checkout inactivity | Seconds before a cart or checkout counts as abandoned. |
| Tracking | Whether open and click tracking is enabled in Resend. |

Then:

- **Check domain authentication** looks up SPF, DKIM and DMARC for the from-address domain and reports each as
  found or missing. Fix DNS at the domain host; the check does not change anything.
- **Send test email** sends one message through the configured provider to the address entered.

Block checkout: with WooCommerce block checkout, the module registers a marketing-consent checkbox on the checkout
form and stores the customer's choice with the order. Consent is never inferred from login or purchase.

### WhatsApp

WhatsApp credentials are entered on **Tools → WhatsApp Support** (the Setup step links there and shows status):

1. Connect the client's WhatsApp Cloud API account with its own credentials.
2. Verify the connection.
3. Subscribe the app to the business account.
4. Configure the webhook in Meta with the callback URL and verify token shown on the page.

If Meta rejects the token or the subscription lapses, status changes to **Reconnect required**; reconnect from the same
page. The Setup step also lists recent `worker.lease_expired` audit entries (a reply worker lost its lease and the
job was retried).

### Pinterest

| Field | Notes |
| --- | --- |
| Pinterest agent service URL | HTTPS URL of the agency-hosted Pinterest agent. A same-server (loopback) URL is only allowed when the agency enables it; the client cannot turn it on. |
| Tenant ID | Assigned by the agency. |
| Viewer token, operator token, product feed token | Read, command and feed tokens for this tenant. Stored encrypted. |
| Pinterest app ID | Needed for authorization. |

**Authorize** sends the client to Pinterest. Pinterest redirects back to
`/wp-admin/admin-post.php?action=agency_agents_pinterest_oauth`; the plugin posts the authorization code to the agent at
`POST /v1/tenants/{tenant}/oauth`. The agent stores the Pinterest tokens; the plugin never does. The step then shows
token health as reported by the agent.

### Scheduler

Shows whether jobs run on Action Scheduler (preferred, bundled with WooCommerce) or WP-Cron, and the last heartbeat
from each active agent. If WP-Cron is used, or heartbeats are stale, add a real cron job. The page prints the exact
lines for the site, for example:

```cron
# WP-CLI (with Action Scheduler the line also runs due actions)
*/5 * * * * cd /path/to/wordpress && wp cron event run --due-now --quiet
# HTTP
*/5 * * * * curl -fsS -o /dev/null 'https://<site>/wp-cron.php?doing_wp_cron'
```

and recommends `define('DISABLE_WP_CRON', true);` once the real cron is in place.

### General

- **Delete all agent data when the plugin is uninstalled.** Off by default. See [Uninstall](#uninstall).

## 3. Agency Agents → Packages

Packages are the reviewed email and WhatsApp content the agents produced.

- **Starter packages.** Listed from `agent-packages/email/*.bundle.json` and `agent-packages/whatsapp/*.bundle.json`
  (the directory `create-client.sh` writes into the client repository; override with `AGENCY_AGENTS_PACKAGES_DIR`).
- **Samples.** A small allowlist of contract fixtures for trying the editors. Client data is never shipped as a sample.
- **Import** places the package in the channel's **draft**. Nothing is published or activated by importing. Replacing
  an existing draft needs explicit confirmation.
- **Upload** a `.bundle.json` file; it is validated and imported as a draft the same way.
- **Raw JSON editor** (email and WhatsApp). Edit the draft JSON directly. Errors are reported per JSON path with a message; nothing is saved until the whole draft is valid.
- **Download draft JSON** to keep a copy or hand it back to the agency.

Then review the draft in the email editor (**Tools → Email Marketing**) or on **Tools → WhatsApp Support**, publish it,
and activate it.

## 4. Agency Agents → Dashboard

Panels: **Overview, Email, WhatsApp, Pinterest, Customer timeline, Health**. Ranges: 7, 30 or 90 days. Each chart has
a data table and a CSV download. Days are site-timezone days. Series come from nightly daily rollups; breakdowns
from the raw event table.

## Privacy

The plugin registers WordPress personal data exporters and erasers (**Tools → Export/Erase Personal Data**), including
one for agent activity (`agency-agents-events`). Erasure deletes or anonymizes the customer's agent events; attributed
order revenue is kept with the customer reference removed so totals stay correct.

## Secrets and encryption

Client-entered secrets (Resend key, webhook secret, Pinterest tokens) are encrypted by `AgentSecretBox`
(libsodium XChaCha20-Poly1305, or OpenSSL AES-256-GCM).

- Preferred key: `AGENCY_AGENTS_ENCRYPTION_KEY` (constant in `wp-config.php` or environment variable, base64 of 32
  bytes). A database dump alone then does not reveal secrets.
- Otherwise a random key is generated once and stored in the non-autoloaded option `agency_agents_encryption_key`. This
  keeps secrets out of option exports and screenshots, but does not protect against full database access.
- The key never derives from WordPress salts, so rotating salts does not lock the client out. Each ciphertext records
  its key id; values are re-encrypted with the primary key on the next save.
- WhatsApp credentials are re-encrypted with the same box. Credentials written in the older salt-derived format are
  still read.

## Settings precedence

Every reader resolves a setting in this order:

1. The value saved in Agency Agents → Setup (option `agency_agents_settings`; secrets encrypted).
2. A PHP constant `AGENCY_<MODULE>_<KEY>`, for example `AGENCY_EMAIL_AUTOMATION_FROM_ADDRESS` or
   `AGENCY_MARKETING_DATA_RESEND_API_KEY`.
3. The composition config, Settings → Client settings and `AGENCY_*` environment variables.

## Uninstall

Deactivating suspends pending email jobs and clears scheduled agent work; reactivating restores the suspended jobs.
Deleting the plugin keeps all data (tables, options, customer meta) unless the client ticked **General → Delete all
agent data when the plugin is uninstalled**.

## Attribution

Each WooCommerce order gets at most one `order_attributed` event, last touch within 7 days:

1. The landing URL (from WooCommerce Order Attribution, or the plugin's own landing cookie) carries `amid=<message id>`:
   credited to that email.
2. `utm_source=agency&utm_medium=email` credits email; `utm_source=pinterest` credits Pinterest.
3. Otherwise, the customer (user, billing email or phone) clicked an email or chatted on WhatsApp within 7 days before
   the order: credited to the most recent channel.

Revenue is the order total in the order currency.

## Telemetry contract

Agent events follow `contracts/agency/telemetry/agent-event.schema.json`. Raw events are kept for
`telemetry_retention_days` (default 400); daily metrics are kept.

## Migrating from mu-plugins to the plugin

1. Remove `agency-agents`, the engines (`marketing-data`, `whatsapp-engine`, `pinterest-engine`) and the agent
   tier modules from `modules` in `agency.config.json`.
2. Run `bun run agency sync`.
3. Upload `dist/agency-agents-<version>.zip` in Plugins → Add New → Upload Plugin and activate it.

The plugin uses the same options and tables, so no data is lost. If any of the mu modules are still loaded, the plugin
does not load and shows a notice.
