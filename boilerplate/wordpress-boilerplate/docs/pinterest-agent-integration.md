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

## WordPress installation and scheduling

The optional module IDs are `pinterest-agent` (one-time, `launch` profile) and `pinterest-agent-premium` (premium). Both require the tier-neutral `pinterest-engine` and conflict with each other: a client composes exactly one. Each registers its profile and its own operation catalog (`pinterest-launch-operations.json`, `pinterest-premium-operations.json`); the snapshot feed serves only composed profiles. The default baseline is unchanged.

```sh
bun run agency lint pinterest-engine pinterest-agent pinterest-agent-premium
bun run blocks:validate
bun run agency plan --config config/clients/example-pinterest-agents.json
# After selecting these modules for the intended client:
bun run agency sync --config config/clients/example-pinterest-agents.json
```

Configure `AGENCY_PINTEREST_AGENT_SERVICE_URL`, `TENANT_ID`, `VIEWER_TOKEN`, `OPERATOR_TOKEN`, `FEED_TOKEN` using that common prefix; premium uses `AGENCY_PINTEREST_AGENT_PREMIUM_...`. See each manifest for the full environment names. Token values are server-only secrets. Use distinct values for the two plugin connections and the two API roles. Runtime uses `agency_setting`, with environment fallback for ordinary WordPress loading.

Same-VPS agent: `wp_safe_remote_request()` refuses loopback hosts, so set `allow_loopback_service` (`AGENCY_PINTEREST_AGENT_ALLOW_LOOPBACK_SERVICE=true`, agency-only, not client-editable) and use `service_url` `http://127.0.0.1:8093`, `http://[::1]:8093` or `http://localhost:8093`. Only those exact hosts (any port, no credentials, no path) are accepted and they use `wp_remote_request()` with redirects disabled; every other origin must be HTTPS and keeps `wp_safe_remote_request()`.

The feed is `/wp-json/agency/v1/pinterest/snapshot?profile=launch` or `profile=premium`. Disabled feeds and invalid tokens fail permission checks. WooCommerce product CRUD reads preserve variations, source image dimensions and unknown quantities. Product IDs are `woo_<product_or_variation_id>`. Prices/stock are not updated by the plugin. The export paginates up to 5,000 variants (the agent's snapshot bound) and fails instead of truncating; `verified_facts` carry merchant-entered brand (`product_brand`) and visible attributes. Backorders count as in stock; a stock status WooCommerce does not define is sent as unknown (`in_stock: null`). On a headless site, set `storefront_base_url` in the headless module to the storefront's `https://` origin; product URLs then use that origin with the WordPress path and query. Invalid values are ignored and the WordPress permalink is sent.

Product events: on `woocommerce_update_product`, `woocommerce_update_product_variation`, `woocommerce_product_set_stock_status`, `woocommerce_variation_set_stock_status`, `wp_trash_post` and `before_delete_post` the launch module queues canonical IDs and, on `shutdown`, sends one non-blocking `POST /v1/tenants/{tenant}/events/product` per change type (`product.updated`, `product.out_of_stock`, `product.deleted`). Nothing is sent while the launch connection is disabled; a failed send never affects the save. The dashboard shows token health, scheduled/pending/published counts, a publication table, queued live-Pin actions and analytics, each with a **Raw data** disclosure. The launch actions add **Publish approved Pins automatically when due** (agent scheduler opt-in) and **Apply a queued live-Pin update or withdrawal**.

The page, its forms and every POST use one capability, `manage_woocommerce` (filter `agency_pinterest_capability` to change it); mutations also require a profile nonce. Saved options use autoload=false. Root entries do not depend on activation hooks, so generated must-use module loading works normally. Premium registers an hourly WP-Cron event only after explicit enablement and scheduler opt-in. The event runs bounded daily/weekly/monthly reviews and approved due jobs; WP-Cron timing depends on traffic. Use an agreed external cron owner for stricter timing. Disabling clears the local scheduled hook after pausing the HTTP service.

Source: `modules/pinterest-engine/src/` contains separate connection/client, workspace/operation factory, Woo catalog, ZIP exporter, dashboard and plugin/factory classes. `modules/pinterest-agent/` and `modules/pinterest-agent-premium/` each have their manifest, entry and operation catalog. Read `docs/architecture/module-contract.md`; generated copies under `wordpress/site/web/app/mu-plugins/agency/` are rebuilt through the CLI, never edited manually.

Verify with `bun run blocks:validate`, `bun run agency lint --all` and PHP syntax checks. `modules/pinterest-engine/tests/pinterest-plugin-boundary-tests.php` and `pinterest-plugin-events-loopback-and-dashboard-tests.php` run with synthetic WordPress functions in isolated PHP 8.3 processes, once per profile module present (`docker run --rm -v "$PWD":/app -w /app php:8.3-cli php modules/pinterest-engine/tests/<file> [launch|premium]`). `pinterest-woocommerce-catalog-feed-tests.php` (feed stock, paging, storefront links) and `modules/pinterest-agent-premium/tests/pinterest-premium-operations-tests.php` (premium catalog, review cadence) run the same way without a profile argument. Native account installation and live Python service reachability remain deployment acceptance checks.

Official contracts checked: [REST permissions](https://developer.wordpress.org/rest-api/extending-the-rest-api/routes-and-endpoints/), [custom endpoint registration](https://developer.wordpress.org/reference/functions/register_rest_route/). The implementation uses WooCommerce CRUD and the boilerplate module contract, not raw order/post-table writes.


## Erase all Pinterest data

Mu-plugin modules have no uninstall step. An administrator can open the Pinterest page and use **Erase all Pinterest data** at the bottom. Type `ERASE PINTEREST DATA` to confirm. It deletes every `agency_pinterest_*` option (settings, evidence, catalog preview, dashboard cache) and stops the premium review job. Pins already on Pinterest stay. Connection secrets saved in Agents → Setup stay.

## Verification record

See [the dated integration checks](pinterest-plugin-verification-2026-11-22.md) for tested flows and activation limits.
