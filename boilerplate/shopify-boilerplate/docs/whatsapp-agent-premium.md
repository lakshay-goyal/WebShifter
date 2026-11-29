# Connect WhatsApp Agent Premium to both boilerplates

The optional **WhatsApp Agent Premium** integration is implemented in both stores.
The Python service owns OpenAI/LangGraph, reports, policy checks, immutable campaign
approval and the durable outbox. The store plugin owns its authenticated dashboard
and read-only evidence feed. Execution stays `MANAGED_RUNTIME`; `STORE_PLUGIN` does
not mean running Python inside PHP or Shopify.

```mermaid
flowchart LR
    S[Shopify Premium admin feature] -->|server-only API tokens| P[Python Premium API]
    W[WordPress Premium service module] -->|server-only API tokens| P
    P -->|independent read-only feed token| S
    P -->|independent read-only feed token| W
    C[Premium server cron] --> P
    P --> R[Daily metrics and weekly reports]
    P --> A[Operator review and policy checks]
    A --> M[Client-owned Meta account]
```

## Source locations

- Shopify: `apps/admin/app/features/whatsapp-agent-premium/`, admin URL
  `/app/whatsapp-premium`, feed `/api/whatsapp-premium-feed`. It builds only on the tier-neutral
  `features/whatsapp-engine/` (connection, inbox at `/app/whatsapp-inbox`, Cloud API, approved-template campaigns,
  worker); the one-time chatbot (`features/whatsapp-support/`) is absent from premium clients.
- WordPress: `modules/whatsapp-agent-premium/`, Tools → WhatsApp Premium,
  feed `/wp-json/agency-whatsapp-premium/v1/feed`.
- Python: `data_sources/premium_plugin_feed.py`, registered source kind
  `premium_plugin`; existing feature API routes handle dashboard actions.
- Shared contracts: the two JSON files are stored in each plugin feature and in the
  Premium repository’s `integrations/boilerplates/` folder. Update all three copies when extending operations or feed fields.

These are source integrations for client-owned deployments, not a separately
published Shopify App Store app or a WordPress.org listing.

## Configure each client

1. Deploy the Python service on persistent storage behind public HTTPS. Use
   `whatsapp-premium --config /protected/client-config.json serve --host 127.0.0.1 --port 8080`
   behind your reverse proxy. Keep the database private. See the Premium repository’s `docs/OPERATIONS.md`.
2. Copy the appropriate example configuration from this folder to a private path.
   Set the exact tenant ID, store host, Meta WABA/phone IDs and `account_key`
   (`WABA_ID:PHONE_ID`). Examples deliberately keep live sending off and Meta
   ownership unverified. Set `reasoner` to `openai` with a server-only key for AI
   weekly reviews. Daily review metrics do not require an OpenAI call.
3. Generate **three different random secrets of at least 32 characters** per
   client: viewer, operator and feed tokens. The Python tenant's API token references
   resolve to the same viewer/operator values used on that client's store server.
   The source's `token_env` resolves to that store's feed token. Never share these
   values across tenants, roles, browser code or source control.
4. Configure that boilerplate's server settings, then enable Premium in its admin
   dashboard. Complete the matching existing WhatsApp connection first. Resolve
   any queued/sending/held inbox marketing campaigns before enabling Premium.
5. Use Connection status, a Daily performance check and Saved performance reports
   to validate the connection. Confirm real source coverage before enabling sends.
6. Install the reviewed schedules from the Premium repository’s `deploy/cron.example`
   **on the Premium server**, with its protected configuration/environment. Do not
   install a second reporting scheduler in either store. No schedule is installed
   by copying source or enabling the plugin. The dashboard's daily/weekly/monthly
   actions use `/scheduled-reviews/{cadence}`, calculate complete periods in the
   tenant timezone and reuse existing report/job deduplication.

### Shopify server variables

```dotenv
WHATSAPP_PREMIUM_API_URL=https://premium.example.com
WHATSAPP_PREMIUM_SHOP=client.myshopify.com
WHATSAPP_PREMIUM_TENANT_ID=shopify-client
WHATSAPP_PREMIUM_VIEWER_TOKEN=
WHATSAPP_PREMIUM_OPERATOR_TOKEN=
WHATSAPP_PREMIUM_FEED_TOKEN=
```

The verified Shopify session must match `WHATSAPP_PREMIUM_SHOP`. This matches the
boilerplate's separate client deployment model. Other installed shops cannot use
this connection. Existing marketing grants can view setup status; the store owner
runs Premium actions, including read commands. The Python Shopify source supplies
catalog/customers/orders; configure its current Admin scopes/credential lifecycle
as described in the Premium repository’s `docs/SOURCES.md`. The new plugin feed adds retained
WhatsApp history, consent and authenticated account links. It does not create a
new Shopify GraphQL integration or change scopes automatically.

### WordPress module selection and variables

Use `config/clients/example-whatsapp-premium.json` as a composition example, or
add `whatsapp-agent-premium` to the intended client's `include` list. Then run:

```sh
bun run agency validate --config config/clients/your-client.json
bun run agency sync --config config/clients/your-client.json
```

The module declares its `core` / `whatsapp-automation` dependencies; defaults for
other clients stay unchanged. Only edit `modules/`, not generated loader copies.
Configure environment-backed settings on the store server:

```dotenv
AGENCY_WHATSAPP_AGENT_PREMIUM_API_URL=https://premium.example.com
AGENCY_WHATSAPP_AGENT_PREMIUM_TENANT_ID=wordpress-client
AGENCY_WHATSAPP_AGENT_PREMIUM_VIEWER_TOKEN=
AGENCY_WHATSAPP_AGENT_PREMIUM_OPERATOR_TOKEN=
AGENCY_WHATSAPP_AGENT_PREMIUM_FEED_TOKEN=
```

Administrators use nonce-protected forms. The feed requires a separate bearer
secret and exact configured tenant, independently of WordPress browser cookies.
When WooCommerce is enabled, its CRUD APIs export published product facts and order
history, compatible with HPOS. No public WooCommerce consumer key is needed. Without
WooCommerce those collections are unavailable. Non-commerce WordPress content,
arbitrary third-party plugin analytics and abandoned-checkout tracking need an
additional reviewed adapter; the plugin does not fabricate those data sources.

## Services available through both dashboards

| Capability | Dashboard actions |
| --- | --- |
| Reporting | Daily, weekly, monthly and custom periods; saved reports; configured CRM delivery |
| Operations | Meta connection status/verification; jobs and outbox; pause/resume; receipt reconciliation; bounded approved-message dispatch |
| Campaigns | Evidence-backed journey suggestions; template/audience/schedule/cost draft; exact-fingerprint approval; cancellation |
| Customer assistance | Verified product recommendations; support triage; lead qualification; product-template drafts |
| Experiments | Audience/window/minimum sample; plan approval; observed outcome evaluation; campaign experiment assignment |
| Customer control | Human takeover; explicit service reply; Premium handoff release; marketing opt-out; erasure; retention cleanup |

Outbound marketing continues to require explicit current WhatsApp consent, approved
Meta templates, supported destination, budget, stock/fact checks and a separate
operator approval. No AI proposal approves itself. Imported button selections and
query resolutions are untrusted evidence. Catalog recommendation and support
results are operator-assisted tools in this release; the deterministic customer
chatbot is not silently replaced by an autonomous sales bot.

## Coordination, privacy and limits

- Enabling Premium refuses unresolved native inbox campaign outboxes. Once enabled,
  new inbox marketing queue actions are blocked under its existing worker lock;
  marketing outreach is approved/queued through Premium. Session support replies
  and the deterministic editor remain available. Resolve any uncertain sends before
  changing ownership. Disabling first pauses the Premium server, then blocks its
  dashboard/feed; deliberately review resumption in the chosen sender.
- Premium takeover/service replies first take over the local conversation. Releasing
  Premium handoff intentionally leaves the local bot paused; explicitly resume it
  in the support inbox. Marketing opt-out records local revocation before calling
  Premium. Erasure first persists the Premium tombstone, then erases local history;
  a partial failure can be retried. Backups/provider logs remain separate systems.
- An account-code link proves identity, not permission. Unknown consent stays
  unknown; STOP wins. Country enrichment needs a verified account link and the
  same destination phone on the commerce account. Missing country prevents a send.
- Feeds paginate all retained evidence (100 rows/page, up to 1,000 pages). Current
  consent/handoff records are included even outside the report period. Collection
  fails on wrong tenant/account, duplicate/repeated pages or incomplete evidence.
  Pages are not a transaction-isolated export; changes during a long collection
  can require retrying. Final send checks refresh sources, but store/provider
  callbacks and the separate Premium database do not form a distributed transaction.
- Message bodies and provider credentials are excluded from the feed; observed
  message/choice/status timestamps, consent evidence and query resolution remain
  private client data. Feeds and admin responses are uncached. Set retention for
  this data and independently for hosting logs/backups.
- Exact read time, missing click/cost data, incremental profit and unavailable
  checkout/birthday/replenishment events stay unavailable. A journey suggestion
  alone is not evidence that the required source event exists.
- New Premium Meta receipts go to the Python service's signed callback; keep the
  original support callback subscribed for its history. Verify account subscriptions
  and delivery in the client's Meta setup. No public callback, credential, schedule,
  campaign or live send is activated by local tests.

## Extend the integration

Add a Python capability behind its narrow interface/factory, add its authenticated
API operation, then update `premium-operation-catalog.json` in all three locations.
The TypeScript/PHP request factories accept only registered operations/fields and
bind tenant/reviewer on the server. Add a test for permissions, path construction,
response safety and source coverage. Feed additions need a versioned field contract
and a corresponding Python normalizer; never export arbitrary stored records.
