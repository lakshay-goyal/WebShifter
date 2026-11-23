# Connect the premium service to the boilerplates

`email_agent_premium` is the shared integration feature name. Each platform uses
its normal `email-agent-premium` directory/module ID. The plugins connect the
client-owned Shopify or WordPress application to this Python service; they do not
embed an OpenAI key, Python interpreter or model in a browser.

## What runs where

| Owner | Responsibility |
|---|---|
| Client boilerplate | Authenticate staff, persist local enable/schedule settings, capture verified interactions, export a protected snapshot, show premium dashboards and apply synchronized suppressions/history |
| Premium Python service | Normalize sources, compute metrics and segments, generate structured AI insights/content, persist approved campaigns and experiments, submit approved emails, verify provider feedback and produce reports |
| Client-owned provider account | Authenticate the sender domain, submit mail and supply signed delivery/engagement feedback |
| Deployment scheduler | Wake the selected daily/weekly/monthly job owner and approved-message worker |

Native transactional OTPs, order receipts and shipping messages remain in their
existing runtime. Before enabling premium journeys, decide which runtime owns each
marketing flow so two systems do not independently send the same welcome/cart
campaign. A plugin being selected is not proof that a provider, sender DNS, snapshot
feed or external scheduler is configured.

## The two authenticated connections

1. **Plugin to Python:** the plugin's server sends a tenant-scoped bearer credential
   to the configured premium HTTPS URL. The verified Shopify shop or WordPress site
   determines the tenant mapping. Browser form fields cannot select another tenant
   or destination. Operator credentials authorize campaign/settings actions; viewer
   credentials authorize aggregate report views.
2. **Python to plugin:** the `http_snapshot` source uses a separate snapshot bearer
   token to read the plugin's HTTPS feed. This token grants data export for exactly
   one configured shop/site. It is not a Shopify Admin token or a premium operator
   credential. Disabled integrations reject feed requests.

Use distinct secret values for each client and purpose. Keep OpenAI, Resend,
Shopify Admin, webhook and link-signing secrets in the Python deployment's
environment. Local plugin credentials also stay server-side. Do not paste them in
campaign JSON or ship them as browser JavaScript configuration.

## Configure the Python tenant

Start with a private copy of `examples/config.json`, replace all synthetic sender
and business details, then configure the appropriate sources. This illustrates the
source portion for a Shopify client:

```json
{
  "id": "client-a",
  "sources": [
    {
      "kind": "shopify",
      "options": {
        "shop_domain": "client-a.myshopify.com",
        "token_env": "CLIENT_A_SHOPIFY_ADMIN_TOKEN",
        "api_version": "2026-10"
      }
    },
    {
      "kind": "http_snapshot",
      "options": {
        "url": "https://client-app.example/api/email-agent-premium/snapshot?shop=client-a.myshopify.com",
        "token_env": "CLIENT_A_SNAPSHOT_TOKEN"
      }
    }
  ],
  "api_token_env": "CLIENT_A_PREMIUM_OPERATOR_TOKEN",
  "read_token_env": "CLIENT_A_PREMIUM_VIEWER_TOKEN",
  "webhook_secret_env": "CLIENT_A_RESEND_WEBHOOK_SECRET",
  "link_secret_env": "CLIENT_A_PREFERENCE_SIGNING_SECRET"
}
```

This is a fragment, not a complete deployable tenant configuration. The native
Shopify adapter supplies authorized customers, products/variants and orders. The
plugin supplies its local email/interaction records and explicit local consent or
suppression evidence. Shopify customer and variant IDs must use the same full GID
namespace in both sources. Required protected customer data and order-history
permissions still need the client app's actual Shopify authorization.

For a WordPress client, point an `http_snapshot` source at the module's protected
feed under `/wp-json/agency-email-premium/v1/snapshot`. Its complete WooCommerce
collector can provide catalog/orders and explicit consent under its documented
record bound. If a particular deployment instead collects store data with the
native `woocommerce` source, use the same decimal-string customer/product IDs and
avoid duplicating one authoritative message stream.

The feed's `collected_at` is the real capture time. A cached export or failed
refresh must not be relabeled as newly collected. The source returns canonical
`Snapshot` JSON with aware timestamps and decimal price/revenue strings, without
raw email bodies, chat transcripts or credentials. If its record bound is exceeded,
the plugin must fail or declare incomplete coverage; it must not silently truncate
and report complete history.

## Enable each platform integration

In the Shopify boilerplate, use the Email Agent Premium feature's README and
`docs/email-agent-premium.md` for its server-side shop connection mapping, online
staff authorization and authenticated background route. The embedded app's native
navigation exposes the premium dashboard after the feature is configured.

The Shopify server's `EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON` maps the verified
`*.myshopify.com` domain to `tenant_id`, `base_url`, `api_token_env`, `read_token_env`,
`snapshot_token_env` and `worker_token_env`. Values ending in `_env` name separate
server environment variables; they are not tokens themselves. An optional
`event_secret_env` supports authenticated trusted interaction adapters. Declare
`ledger_complete: true` only after verifying the local ledger represents every
marketing sender used for global caps. `tracking_state` must reflect actual provider
configuration. Use the feature README's complete mapping example.

In the WordPress boilerplate, select the optional `email-agent-premium` module in a
client composition and follow its README. The module depends on the existing email
automation/marketing history modules. Run the agency composition sync to generate
the loader; never edit the generated must-use plugin files directly. The default
boilerplate composition does not activate premium for unrelated clients.

WordPress resolves `AGENCY_EMAIL_AGENT_PREMIUM_SERVICE_URL`,
`AGENCY_EMAIL_AGENT_PREMIUM_TENANT_ID`, `AGENCY_EMAIL_AGENT_PREMIUM_OPERATOR_TOKEN`
and `AGENCY_EMAIL_AGENT_PREMIUM_SNAPSHOT_TOKEN` server-side. Its
`AGENCY_EMAIL_AGENT_PREMIUM_ENABLED` gate and dashboard enablement must both permit
operation. The typed `complete_email_ledger` setting defaults to false. A source
token must have at least 32 bytes. See the module manifest for record/history bounds
and optional consented product-view capture.

The dashboard's local enable switch and schedule owner are persisted client
settings. Connection credentials require owner/administrator control. Ordinary
marketing actions use the platform's existing explicitly granted marketing access.
WordPress requires both nonces and capability checks; Shopify requires an online
verified session and same-origin form requests.

## Dashboard capabilities

The bridge API provides aggregate dashboards/reports, verified audiences and
segments, product recommendations, journey proposals, campaign creation and
preview, explicit approve/queue/cancel controls, frozen experiments with holdouts,
sender-domain audit, operational state, calendar facts and policy settings.

The settings endpoint accepts only approved tenant policy/brand/AI fields, with an
expected revision to reject concurrent stale edits. It cannot change credentials,
tenant identity or source bindings. Saving changed content, audience, dates or
policy invalidates existing campaign approvals; review and approve the new state.

A preview is not a send or approval. Journey generation and report cron jobs do
not grant approval. Queued marketing messages are submitted only by a separately
enabled worker after it rechecks current consent, suppression, verified stock,
caps, quiet hours, cancellation and expiry. Live sends remain disabled until the
client's provider and acceptance checks are complete.

## Feedback, opt-outs and privacy

Point the client Resend account's signed callbacks at
`/v1/webhooks/resend/{tenant_id}` on the Python host. The bridge's protected
`sync-state` endpoint returns premium-owned accepted messages, matching provider
events and suppression changes. The platform imports these idempotently and updates
its native suppression state. Imported premium records must not be exported back
as new native sends, which would double-count them.

Submission acceptance is distinct from delivery. Observed opens/clicks remain
privacy-affected and do not prove a human read. Unknown events and pending or
uncertain submissions must not be turned into delivered messages.

Local customer privacy requests propagate to Python through durable retryable
privacy work. Python erasure is tenant-scoped and requires an exact confirmation.
Erasure tombstones prevent old source exports from restoring erased customers.
Deleting local data does not itself erase the original store account, provider
logs, backups or other external systems; each has its own privacy responsibilities.

Disabling or uninstalling the platform integration requests a durable remote pause.
An existing Python worker checks that stored pause before every submission. An
explicit resume resets live sending to disabled and requires new campaign approval.
An uninstall or whole-shop privacy request may also enqueue confirmed tenant erasure;
its tombstone prevents late imports or in-flight callbacks recreating that tenant's
records. It cannot be reversed by a normal resume or settings request.

## Scheduling and acceptance

Choose one owner for recurring reviews: either the Python deployment cron or the
platform plugin scheduler. WordPress's WP-Cron is traffic-driven; use a real system
scheduler for reliable wakeups. Shopify's secret background endpoint requires an
external scheduler. Neither a dashboard button nor source code installs hosting or
a recurring system job automatically.

Before live activation:

1. Deploy Python on a persistent disk behind HTTPS and configure one tenant with
   unique credentials and verified sender/business facts.
2. Configure the selected plugin and verify unauthorized, wrong-tenant and disabled
   feed requests are denied. Confirm exported JSON matches the canonical schema.
3. Run a daily and weekly review. Verify metrics against retained source records,
   missing coverage labels and comparison windows.
4. Save/reload local enable/schedule settings and remote policy facts. Test that a
   stale settings revision is rejected and saved settings survive restart.
5. Create, preview and approve a dry-run campaign, queue it, and inspect the local
   previews. Confirm no holdout, suppressed or unconsented recipient enters delivery.
6. Test a signed delivery callback, duplicate callback, opt-out synchronization,
   customer erasure and a provider timeout. An uncertain send is held for review.
7. Perform a separately authorized live test with designated test recipients, then
   enable the chosen recurring schedule and monitor errors, stale data and usage.

Automated tests use synthetic source records and mocked HTTP/model/provider calls.
They verify the implementation contract, not the existence of live stores, domain
authentication, production credentials or a deployed scheduler.
