# Feature activation

Scaffolding creates code and configuration. A WordPress client still needs
licences, accounts, hosting and admin steps that only the client can own. Use
this list before promising a feature, and record the outcome in
[completion-record.md](completion-record.md).

What WooCommerce does natively, and what needs an extension, is in
[architecture/ecommerce-features.md](architecture/ecommerce-features.md). Agent
setup is in [client-setup.md](client-setup.md). This page does not repeat them.

## Eligibility to verify first

| Feature | Constraint |
|---|---|
| Subscriptions, bookings, memberships, bundles, multi-currency | A paid WooCommerce extension (or approved alternative) and its licence |
| Live payments | A gateway account in the client's name, approved for their country and products |
| Carrier rates and labels | A carrier or shipping-plugin account |
| Tax automation | A tax service account, or manual rates the client maintains |
| Reliable background jobs | A host that allows a real system cron (or WP-CLI cron) |
| MCP access for AI clients | The official `mcp-adapter` plugin; it is a developer preview |
| Native mobile app | A separate, scoped project; the baseline ships responsive web only |

## Licences: WooCommerce and extensions

1. List every paid plugin or extension the client composition needs. Check
   `requiresPlugins` in each selected `modules/<id>/module.json` and the
   extension list in [ecommerce-features.md](architecture/ecommerce-features.md).
2. Buy each licence in the client's account, not the agency's, so renewals and
   support stay with the client after handover.
3. Activate the licence key in **WooCommerce → Extensions → My subscriptions**
   (or the vendor's own settings page). Connect the site to WooCommerce.com when
   the extension uses it for updates.
4. Record the vendor, renewal date, yearly cost and who pays in the release
   runbook. An expired licence usually stops updates, not the site, but some
   vendors also stop support and security fixes.
5. Install paid plugins through Composer when the vendor offers a private
   repository; otherwise upload the zip and note the version in the runbook.

Never commit licence keys. Keep them in the client's admin or in the host's
environment.

## Hosting limits

Confirm these on the client's host before launch. The local stack uses the
values in `infrastructure/docker/wordpress/php.ini`. **Tools → Site Health** and
the `diagnostics` module show the live values.

| Setting | Need | Why |
|---|---|---|
| PHP version | 8.3 or newer (`wordpress/site/composer.json`) | Composer refuses to install on older PHP |
| `memory_limit` | 512M locally; at least 256M in production | WooCommerce admin, imports and the agents' batch jobs |
| `max_execution_time` | 300 locally; at least 60 in production | Imports, feed builds and exports |
| `upload_max_filesize` / `post_max_size` | 128M locally | Media and product CSV imports |
| Real cron | A system cron or WP-CLI timer every 5 minutes | WP-Cron only runs on page views |
| Object cache | Redis or Memcached when the host offers it | Options, transients and cart sessions under load |
| WP-CLI and SSH | Needed for deploys and the agents' cron line | See [runbooks/deployment.md](runbooks/deployment.md) |

For real cron, use the lines that **Agency Agents → Setup → Scheduler** prints
for the site ([client-setup.md](client-setup.md#scheduler)), then set
`DISABLE_WP_CRON` to `true`. Action Scheduler (bundled with WooCommerce) runs
its due actions from the same cron line. Hosts that block system cron need an
external HTTP cron service calling `wp-cron.php`.

## Payment gateway accounts

1. The client opens the gateway account (for example WooPayments, Stripe or
   PayPal) in their own business name and finishes the provider's identity and
   bank checks. The agency never holds live payment credentials.
2. Install the gateway plugin, connect it in **WooCommerce → Settings →
   Payments**, and keep it in test or sandbox mode first.
3. Test a successful payment, a declined card, an abandoned checkout and a
   refund from the order screen. Check the order status and the email each one
   sends.
4. Switch to live mode only after the client approves, then place one real
   low-value order and refund it.
5. Remove demo gateways (cheque, cash on delivery, bank transfer) the client
   does not use.

## Agents (email, WhatsApp, Pinterest)

The client sets up the agents in their own admin at **Agency Agents → Setup**.
Credentials and settings are saved there and encrypted. The agency ships the
plugin zip or the mu-plugin modules and may pre-fill optional defaults.

1. Install one way only: the `agency-agents` plugin zip or the mu-plugin
   composition ([client-setup.md](client-setup.md#1-install)).
2. The client completes the Email, WhatsApp, Pinterest, Scheduler and General
   steps in **Agency Agents → Setup**.
3. The client imports and publishes packages in **Agency Agents → Packages**.
4. A real cron runs the scheduled jobs (see [Hosting limits](#hosting-limits)).
5. Results appear in **Agency Agents → Dashboard**.

Full steps, secrets handling and settings precedence: [client-setup.md](client-setup.md).

## Client services

| Service | WordPress/WooCommerce work | Verify |
|---|---|---|
| Shipping | Zones, methods, classes; carrier plugin if needed | Rates for representative destinations |
| Tax | Tax options and rates, or a tax service | Totals for representative addresses |
| Email delivery | SMTP or a transactional email provider for WordPress mail | Order emails and password resets arrive |
| Analytics / consent | `analytics` and `consent` modules, the client's measurement IDs | Tags fire only after consent |
| SEO / redirects | `seo` and `redirects` modules, sitemap and robots | Canonical URLs, schema, sitemap |
| Backups | `backups` module or the host's backups | A restore tested on staging |
| Security / CDN | `security` and `cdn` presets, host firewall | Login protection, headers, cache rules |
| Multilingual | `multilingual` module and the chosen translation plugin | Language switch, checkout per language |

Do not install every marketplace plugin in a starter; each client chooses services.

## AI abilities and MCP

- `ai-abilities` registers read abilities through the WordPress Abilities API,
  with a guarded `agency/v1/ai/*` REST mirror. Set `required_capability`, the
  rate limit and `allow_write` per client. Writes stay off unless the client
  asks for draft creation. See [modules/ai-abilities/README.md](../modules/ai-abilities/README.md).
- `mcp` guards the endpoint of the official MCP Adapter plugin. Install the
  adapter (`wp plugin install mcp-adapter --activate`), keep `require_auth` on,
  and set `allowed_roles` and the `expose_abilities` allowlist. See
  [modules/mcp/README.md](../modules/mcp/README.md).
- Give each AI client its own WordPress user with the smallest role that works,
  and an application password the client can revoke.

## Mobile

The baseline is responsive web. A native app is a separate deliverable with its
own accounts (Apple, Google), signing and store review. Use the Store API for
shopper data in an app and keep `/wc/v3` keys on a server you control.
