# Connect Email Agent Premium

`email_agent_premium` is an optional integration with the separately deployed
Python premium service. The Shopify implementation follows feature-folder naming
as `apps/admin/app/features/email-agent-premium/`; its entry page is
`/app/email-agent-premium`. The static authoring agent and native transactional
notifications keep their existing ownership.

## Client connection

Set a fixed server-side mapping in `EMAIL_AGENT_PREMIUM_CONNECTIONS_JSON`:

```json
{
  "client.myshopify.com": {
    "tenant_id": "client-a",
    "base_url": "https://premium.example.com",
    "api_token_env": "CLIENT_A_PREMIUM_OPERATOR",
    "read_token_env": "CLIENT_A_PREMIUM_VIEWER",
    "snapshot_token_env": "CLIENT_A_PREMIUM_SOURCE",
    "worker_token_env": "CLIENT_A_PREMIUM_WORKER",
    "event_secret_env": "CLIENT_A_PREMIUM_EVENT_SECRET",
    "ledger_complete": false,
    "tracking_state": "unknown"
  }
}
```

Inject real independent secret values through the deployment environment. The
operator/viewer values must match that tenant's Python configuration. Source and
worker tokens are separate. The optional event secret authenticates trusted
external interaction producers. Different shops cannot share the same remote
tenant or source/worker secret. Browser inputs cannot choose a tenant, URL or token.
Production requires a credential-free HTTPS origin; local HTTP is permitted only
for explicitly flagged nonproduction fixtures, never in production.

Configure the Python tenant with both its native `shopify` source and:

```json
{
  "kind": "http_snapshot",
  "options": {
    "url": "https://agency-app.example.com/api/email-agent-premium/snapshot?shop=client.myshopify.com",
    "token_env": "CLIENT_A_PREMIUM_SOURCE"
  }
}
```

The native Python Shopify source supplies authoritative customers/consent,
variant inventory/pricing and orders. The plugin feed supplies retained native
email messages, engagement, suppression, workflow state and verified interactions.
Canonical customer IDs are Shopify Customer GIDs; catalog/order product IDs use
ProductVariant GIDs. The feed does not export message bodies, inbound questions,
provider credentials or unverified browser identities.

Set `ledger_complete: true` only after verifying that all marketing senders are
represented in the ledger. Missing tracking stays unknown; each message's tracking
state and the per-shop declaration must support completeness. An HTTP response
does not establish lifetime history. Feed record/byte limits fail explicitly
rather than silently claiming a partial dataset is complete.

## Dashboard and activation

1. Deploy the Python service, configure its tenant, source feeds and environment
   secrets. Keep its provider `dry_run` and `live_sending: false` initially.
2. Deploy this app code and existing MarketingRecord/EmailAutomation database
   migrations. Configure an authorized installation and marketing permissions.
3. Open **Email Agent Premium** as the owner, enable the connection, choose the
   store timezone and exactly one schedule owner, then save/reload.
4. Run diagnostics and inspect reports, source coverage, audience IDs, consent,
   product availability and segments. Create journey drafts or a grounded campaign;
   preview it, approve the exact content/audience and queue separately.
5. Prepare experiments with immutable control/variant/holdout assignments; approve
   both returned campaign drafts before queueing. Holdouts are never sent.
6. Edit brand, approved facts/calendar and sending controls through owner settings.
   Saves use the service revision; changed settings invalidate old approvals.
7. Complete client-owned sender/provider, tracking, unsubscribe and designated-test
   recipient acceptance before enabling live delivery in Python.

The dashboard exposes readable metrics, summaries, hypotheses, action plans,
audience/segment tables, operations and reviewed campaign controls. Advanced
structured briefs/facts/experiment details remain available for precise setup.
Campaign previews are sandboxed; preview/report jobs do not send marketing email.

## Background jobs and lifecycle

Invoke the server-owned endpoint with a separate worker bearer token:

```text
POST https://agency-app.example.com/api/email-agent-premium/worker?shop=client.myshopify.com
Authorization: Bearer <CLIENT_A_PREMIUM_WORKER>
```

Call it every 15 minutes from the client's external scheduler. Shopify does not
install or host this cron automatically. With Python schedule ownership, the
plugin tick only syncs feedback and retries privacy/lifecycle propagation. With
plugin ownership it also runs selected daily, Monday-weekly, first-day-monthly
reviews and optionally processes already-approved due campaigns. Durable job
claims prevent automatic replay after unknown outcomes. Choose only one review/
delivery schedule owner; keep the feedback/lifecycle tick configured either way.

Remote accepted messages and feedback are imported into the existing native
marketing history using a `premium:` namespace and exact event correlation.
Duplicate feedback does not increase open/click counters. Premium-imported rows
are excluded from the source feed to avoid counting them twice. Remote opt-outs,
bounces and complaints update native EmailAutomationSuppression records.

Already authenticated application event routes capture supported subscription,
cart/checkout activity and order events. The optional signed event route accepts
the bounded supported interaction catalog for trusted client adapters; it does
not turn arbitrary visitor IDs into verified customers. Product views, birthdays,
rewards, stock/price notifications and B2B events require real verified producers.

Disabling queues a remote pause; uninstall does the same after Shopify webhook
verification. Customer redact queues a customer erasure; shop redact queues tenant
erasure after local cleanup. Keep the worker binding and tick until pending
privacy/lifecycle work is acknowledged. An explicit owner resume forces Python
live sending off and requires new approvals. Whole-tenant erasure is irreversible
within this service and needs a newly provisioned tenant before reactivation.

## Validation and limits

```sh
bun test tests/email-agent-premium
cd apps/admin
node_modules/.bin/react-router typegen
node_modules/.bin/tsc --noEmit
node_modules/.bin/react-router build
```

The standard root admin typecheck wrapper currently reaches an unrelated existing
Shopify UI-extension type-generation mismatch before TypeScript. Record it
separately; do not change extension versions to hide that baseline failure.
Local tests use fake Shopify auth/HTTP and isolated SQL; the synthetic browser
fixture exercises the real dashboard/controller. They do not establish live
Shopify installation, actual OpenAI inference, mailbox delivery or provider setup.

Official authentication contract:
[authenticate.admin v3](https://shopify.dev/docs/api/shopify-app-react-router/v3/authenticate/admin).
See [feature source ownership](../apps/admin/app/features/email-agent-premium/README.md).

See [local verification evidence](evidence/email-agent-premium-2026-11-22/verification.md).
