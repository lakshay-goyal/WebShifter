# Pinterest Agent and Pinterest Agent Premium integration

Two optional plugins expose the two Python services: **Pinterest Agent** for setup/handoff and **Pinterest Agent Premium** for recurring growth operations. They use protocol `pinterest-agent-bridge-v1`; source/model/Pinterest credentials stay in Python. The boilerplate stores merchant evidence, opt-in preferences and cached deliverables. An enabled plugin does not itself authorize a Pin or ad spend.

## Available features

| Feature | Launch plugin | Premium plugin |
|---|---|---|
| Current native product/variant catalog | Yes | Yes |
| Merchant image rights, destination checks, category boards | Persisted review controls | Same controls |
| Native account/claim/tracking verification references | Saved checklist evidence | Readiness findings |
| Boards, keywords, seasonal calendar, grounded Pin drafts | Initial preparation | Recurring planning |
| Reports and editable templates | Portable handoff ZIP, readable after disconnecting Python | Latest and saved reports, template ZIP |
| Publication | Individual exact approval then selected launch publication | Individual exact approval and durable due jobs |
| Measurement | Baseline, unknown until evidence exists | Daily metrics, weekly/monthly interpretation, currency/attribution caveats |
| Experiments | — | Descriptive plan/observation assessment |
| Advertising | Optional setup proposal | Readiness and budget proposal; no ad activation |
| Managed scheduling | No ongoing process required after handoff | Explicit scheduler opt-in, bounded reviews/worker |

Daily reviews never call a model. Configure OpenRouter on the Python service for weekly/monthly reasoning. Merchant photographs and editable SVG templates remain the visual boundary; this integration does not add image synthesis or paid-ad mutation capabilities.

## Start the Python services

Install dependencies from each separate agent repository with `uv sync --frozen --extra dev`. Copy its `examples/service-connections.json` to a private deployment directory. A binding contains a fixed tenant, an agent configuration path, a dedicated control-state directory and distinct environment references for viewer/operator tokens. Supply random token values of at least 32 bytes through the deployment environment; `.env` files are not auto-loaded. Never put token values in a committed JSON file.

```json
{
  "tenants": [{
    "tenant_id": "client-one",
    "configuration_path": "client-agent.json",
    "state_directory": "state/client-one",
    "viewer_token_environment": "CLIENT_PINTEREST_VIEWER",
    "operator_token_environment": "CLIENT_PINTEREST_OPERATOR"
  }]
}
```

`client-agent.json` is a complete configuration based on that agent's existing example, with verified merchant facts, approved hosts and the same tenant. Launch uses `merchant.tenant_id`; premium uses `tenant_id`. Paths in both configuration files resolve relative to the containing file.

```sh
# Run in Pinterest Agent:
uv run --frozen pinterest-launch-api --connections /private/path/launch-connections.json --port 8093
# Run in Pinterest Agent Premium:
uv run --frozen pinterest-premium-api --connections /private/path/premium-connections.json --port 8094
```

Serve the two origins behind HTTPS in deployment. These commands default to loopback; they do not deploy, create public access, install a scheduler or enable live publication. Use one API worker per deployment so tenant operations and launch artifact writes remain serialized. SQLite state must be on persistent storage. The same deployment can hold multiple fixed bindings, each with independent tokens/control directories.

## Connect the native catalog feed

In the launch configuration set `catalog_reader: "boilerplate_http"`. In premium set `source_provider: "boilerplate_http"`. Both accept:

```json
{
  "source_options": {
    "snapshot_url": "https://your-store.example/PLATFORM_FEED_PATH",
    "feed_token_environment": "CLIENT_PINTEREST_FEED"
  }
}
```

The feed token is independent of viewer/operator credentials and must match the corresponding plugin's server environment. HTTPS redirects and private-address origins are rejected. The plugin must be enabled before the agent can read its feed. Current catalog observations are collected natively; imported metrics keep their real timestamps. Missing quantities remain unknown, with premium publication blocked until current stock is verifiable. Prices, stock and product URLs are never supplied by browser commands.

To combine the native feed with authorized live Pinterest account reporting, choose premium `source_provider: "boilerplate_pinterest_reporting"` and add `source_options.reporting` with `analytics_lookback_days` (62 by default), optional supported `trends_region` and explicit `keyword_categories`. Set the numeric Pinterest account ID and token environment reference in the server configuration. The adapter checks token ownership and replaces organic aggregates instead of adding duplicate reporting sources.

## Merchant operating flow

1. Configure the fixed server connection, then enable the intended plugin in its dashboard. Initial setup does not require live publishing.
2. Load the current store catalog. Confirm image rights and destination verification per product; select numeric Pinterest board IDs by category. These controls save persistent evidence consumed by future agent runs. Regenerate and reapprove after changing a board.
3. Record native setup checks only after actually completing them, with a verification reference. This records evidence; it does not install the native Pinterest app or tracking code.
4. Prepare a launch, or run a weekly premium review. Inspect each Pin's exact copy, hosted media, board and destination. Unknown telemetry remains unknown.
5. Approve each selected Pin with an explicit UTC/offset schedule and expiry. Launch then publishes that selected Pin; premium workers process only approved due jobs. Dry runs remain terminal previews, not provider receipts.
6. Download the ZIP of Markdown/JSON/CSV/SVG deliverables. Cached exports remain downloadable without an agent connection. Templates reference merchant photographs; they do not embed image bytes or constitute finished raster uploads.

Research and measurement imports are an advanced input path. Allowed fields are `product_evidence`, `board_ids_by_category`, `launch_setup_evidence`, `setup_evidence`, `launch_research`, `keywords`, `performance`, `orders` and `orders_coverage_complete`. Follow the Python domain contracts. Keyword records should include their actual `observed_at`; undated research remains unverified and is not scored as fresh demand. Launch research requires `observed_at` and `source_reference`.

No native order attribution, GA4 connector or Pinterest pixel is silently installed. Supply normalized merchant-owned order/traffic evidence through imports or an explicit source adapter. `orders_coverage_complete` stays false until the operator has verified coverage. Do not import customer names, emails or Pinterest audience exports. Never add Pinterest/GA4/store attributed totals as separate sales. Relative trend interest is not absolute search volume.

## Approval, failures and scheduling

Viewer credentials cannot mutate. Only a verified platform owner/admin can submit dashboard mutations; the bridge overwrites actor identity from the verified platform session. Feed tokens authorize only the enabled site's bound feed. API commands need idempotency keys; an interrupted key remains held instead of re-executing. Provider submissions preserve the existing durable duplicate and uncertain-outcome protections.

Refresh status after a timeout before taking another action. Reconcile an uncertain publication only with a separately verified provider Pin ID (and launch evidence reference). Reconciliation never grants resend permission. Definite blocked/rate-limited premium jobs require a new draft version and new approval. Do not change mode to upgrade a dry-run job.

Disabling a plugin first pauses the HTTP service, then disables its local feed/schedule. Re-enabling requires explicit resume of a paused service. When plugin pause controls own scheduling, invoke jobs through this HTTP API; direct legacy CLI workers do not read its pause flag. Choose one scheduler owner. No scheduler was installed while developing this integration.

Live Pinterest posting still requires client account access, current app scopes/eligibility, source/media checks and the Python live-publication opt-in. Ad-spend authority and external installation are separate. No live account, model request or real Pin was used in the development checks.

## Protocol and extension map

- Read: `GET /v1/tenants/{tenant}/dashboard`, premium saved report `GET /v1/tenants/{tenant}/reports/{id}`.
- Command: `POST /v1/tenants/{tenant}/commands/{name}` with bearer operator token and `Idempotency-Key`.
- Common commands: `approve-pin`, `reconcile-accepted`, `pause`, `resume`.
- Launch adds `prepare`, `publish-pin`; premium adds `review`, `worker`, `evaluate-experiment`.

The operation catalog is versioned in both plugin copies. New business capabilities belong in a Python feature class and its factory registration. Extend the bridge only with a named, authorized command and matching UI/schema tests; never accept arbitrary API paths, shell commands, configuration paths or live-policy changes from forms.

## Shopify installation and scheduling

Open **Apps → agency app → Pinterest Agent** (`/app/pinterest-agent`) or **Pinterest Agent Premium** (`/app/pinterest-agent-premium`). The two feature descriptors are `apps/admin/app/features/pinterest-agent/plugin.json` and `pinterest-agent-premium/plugin.json`. Both are disabled until a configured shop binding is enabled. Existing Shopify authentication, marketing grants and owner-only settings checks remain in use.

The client normally enters the connection (agent URL, tenant, viewer/operator/feed tokens, storefront URL, Pinterest app ID) in **Agents setup → Pinterest** (`/app/setup`); see [client setup](client-setup.md#pinterest). A saved setup connection is used first. As an agency default, set `PINTEREST_AGENT_CONNECTIONS_JSON` server-side, keyed by the verified `*.myshopify.com` installation:

```json
{
  "client.myshopify.com": {
    "launch": {
      "tenant_id": "client-one",
      "base_url": "https://launch-agent.example",
      "viewer_token_env": "CLIENT_LAUNCH_VIEWER",
      "operator_token_env": "CLIENT_LAUNCH_OPERATOR",
      "feed_token_env": "CLIENT_LAUNCH_FEED",
      "worker_token_env": "CLIENT_LAUNCH_WORKER"
    },
    "premium": {
      "tenant_id": "client-one-premium",
      "base_url": "https://premium-agent.example",
      "viewer_token_env": "CLIENT_PREMIUM_VIEWER",
      "operator_token_env": "CLIENT_PREMIUM_OPERATOR",
      "feed_token_env": "CLIENT_PREMIUM_FEED",
      "worker_token_env": "CLIENT_PREMIUM_WORKER"
    }
  }
}
```

Every referenced secret must be independently supplied with at least 32 bytes; reuse across connections is rejected. Worker credentials are separate from the Python API credentials. No OpenRouter/Pinterest token belongs in the Shopify app. Development-only loopback HTTP requires `PINTEREST_AGENT_ALLOW_LOCAL_HTTP=true` outside production.

The feed path is `/api/pinterest-agent/snapshot?shop=client.myshopify.com&profile=launch` or `profile=premium`. It uses the verified stored offline session and read-products Admin API access; missing permissions fail instead of fabricating success. Catalog export paginates products and each product's variants up to 5,000 variants (the agent's snapshot bound) and fails instead of truncating beyond that. Product IDs are `shopify_<numeric_variant_id>` and variant-specific destination URLs are retained. Stock comes from `availableForSale`, so untracked and continue-selling variants count as in stock; only variants with no availability signal stay unknown. `verified_facts` carry merchant-entered vendor (`Brand: …`) and selected options (`Finish: Natural.`). Products without `onlineStoreUrl` (headless Hydrogen) use the **Headless storefront URL** saved in the launch plugin's settings (`<origin>/products/<handle>`); without it they are skipped. The agent allow-lists `cdn.shopify.com` images for Shopify tenants by default.

### Launch automation (product events, scheduling, analytics; one-time launch profile only)

- `webhooks.products.update` forwards each `products/update` webhook to the launch agent (`POST /v1/tenants/{tenant}/events/product`, operator token, 4-second timeout, `event_id = shopify:<webhook id>`) when the launch plugin is enabled. Archived/draft products send `product.deleted`, fully sold-out tracked variants `product.out_of_stock`, anything else `product.updated`; the agent re-reads the feed and only stales Pins whose product facts really changed. The webhook never fails because of Pinterest.
- **Publish approved Pins automatically when due** (`enable-scheduler`) lets the agent's scheduler publish each individually approved Pin inside its window. Run the scheduler on the agent host (`python -m pinterest_agent.scheduler`); nothing runs in the Shopify app.
- Live Pins whose product changed appear under **Live Pins needing review**; apply a queued update/withdrawal with **Apply a queued live-Pin update or withdrawal** and its action ID.
- The dashboard shows token health, scheduled/pending/published counts, a per-Pin publication table and nightly analytics (impressions, saves, outbound clicks), each with a **Raw data** disclosure.
- Recommended scope: `read_inventory` (owned by the shared `shopify.app.toml`) for reliable `inventoryQuantity`; availability already works with `read_products`. Optionally subscribe `inventory_levels/update` later for stock changes that do not trigger `products/update`.

After merchant opt-in to automatic reviews, an external scheduler may POST `/api/pinterest-agent-premium/worker?shop=client.myshopify.com` with that connection's worker bearer token. Poll on the agreed cadence (for example every five minutes). Daily reviews deduplicate by UTC date, weekly reviews run Monday, monthly reviews on the first, and each poll can process approved due Pins. No external cron is installed by this code.

Source: `apps/admin/app/features/pinterest-engine/` (tier-neutral) owns contracts, connection/client, workspace, native feed, product-event forwarder, profile-parameterized dashboard handlers, ZIP exports and React view; routes inject each profile's operation catalog. `pinterest-agent/` (one-time) holds only the launch descriptor and `pinterest-launch-operations.json`; `pinterest-agent-premium/` adds the premium descriptor, `pinterest-premium-operations.json` and the scheduler boundary. The setup wizard and telemetry pull use `pinterestProfileForClient()` (premium tier → premium profile, else launch). Routes are framework entry points; business logic stays in feature classes. Verify with `bun test tests/pinterest-engine tests/pinterest-agent tests/pinterest-agent-premium` (also file by file) and `bun run --cwd apps/admin typecheck`.

Official contracts checked: [Shopify authentication](https://shopify.dev/docs/api/shopify-app-react-router/latest/authenticate/admin), [2026-10 products](https://shopify.dev/docs/api/admin-graphql/2026-10/queries/products), [variants](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/ProductVariant), [image dimensions](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/Image). Remote code validation was blocked by automatic review; local schema/type/build and integration checks provide the recorded evidence.


## Verification record

See [the dated integration checks](pinterest-plugin-verification-2026-11-22.md) for tested flows and activation limits.
