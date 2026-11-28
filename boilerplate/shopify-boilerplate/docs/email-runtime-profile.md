# Email agent → boilerplate runtime profile v2 (`email/2`)

The machine-readable profile is [`contracts/agency/email/runtime-profile.v2.json`](../contracts/agency/email/runtime-profile.v2.json), vendored byte-identically from `agents/contracts/email/` by `node agents/contracts/sync.mjs` (never edit the vendored copy). The email agent validates against it; this app's allow-lists live in `apps/admin/app/features/email-marketing/email-runtime-profile.ts` and `tests/email-automation/email-runtime-contract.test.ts` fails if they drift. The WordPress plugin implements the same profile and passes the same vectors. This page is the human summary.

No model runs in the client application. The agency runs the email agent once per client; its exported bundle ships as a starter package that the client imports (always into a **draft**), edits, publishes and activates in the admin.

## Bundle

`schema: "agency-email-bundle/v1"` with `workflows[]`, `emails{id: {subject, html, text}}`, optional `delivery` (editor sender and runtime settings) and optional `meta` (`tenant`, `package_revision` = `sha256:<64 hex>` of the canonical JSON without `meta`, `agent {name, version}`, `generated_at`, `runtime_profile` `email/1|email/2`). The app checks meta formats only. Workflows keep `schema: urn:emailkit:workflow`, `schema_version: 1-0-0` and `status: validated`; unknown authoring fields (consent, integration, provenance, …) are ignored. Limits: 30 workflows, 30 steps each, 100 emails, 500,000 characters per template, 5 MB per bundle, waits 1 s–30 days. Each workflow is an acyclic linear chain of `wait`, `send_email`, `exit`.

## Triggers

| Trigger | Scope | Classes | Source in this app |
| --- | --- | --- | --- |
| `customer.login` | customer | both | signed storefront bridge (account view) |
| `customer.created` | customer | both | webhook `customers/create` |
| `customer.subscribed` | customer | both | webhook `customers/update` when email consent becomes subscribed |
| `cart.abandoned` / `checkout.abandoned` | cart / checkout | commercial | signed bridge activity + `inactivitySeconds` |
| `order.placed` | order | both | webhook `orders/create` (customer orders; guests without a customer record are skipped) |
| `fulfillment.shipped` | fulfillment | both | webhook `fulfillments/create` |
| `customer.inactive` | customer | commercial | daily scan: orders placed exactly `trigger.derivation.inactive_days` (30–365) store days ago whose customer has not ordered since |
| `customer.unengaged` | customer | commercial | daily scan of the delivery ledger: no open/click for `trigger.derivation.unengaged_days` (30–365); needs provider tracking |
| `customer.birthday` | customer | commercial | daily scan of customer metafield `facts.birth_date` (YYYY-MM-DD) in the store timezone |
| `inventory.back_in_stock` | inventory | commercial | `POST /api/email-automation/notify-me` subscription + webhook `inventory_levels/update` (≤0 → >0), one notice per subscription |
| `product.viewed` | product | commercial | `POST /api/email-automation/product-view` beacon for an identified customer + `inactivitySeconds`; a newer view, carting or ordering the product cancels it |

Every other catalogue event is unsupported; the agent's planner marks it `blocked_on_runtime`. `trigger.derivation` is rejected except on the three derived customer triggers (descriptive `from/absent/window/description` keys are ignored). `entry.dedupe_key` is `<scope>.id`, reentry `once_per_subject` (scope `subject`, or `customer` for customer triggers). Derived enrollments use period subjects (`customer:<id>:<lastOrderId|anchor date|year>`), so re-running a daily scan is a no-op.

The entry filter `all: [{fact: "<scope>.line_items_count", op: "gt", value: 0}]` is allowed for cart and checkout only. The canonical `order.placed` exit (`since: trigger_time`, `match customer.id`) is allowed for cart, checkout, `customer.inactive`, `inventory.back_in_stock` and `product.viewed`; any later order by the customer stops the sequence. Guards: `all` of `consent.marketing_email eq true` (required for commercial, forbidden for transactional) and/or `recipient.suppressed eq false`. Suppression states: `unsubscribed`, `bounced`, `complained`. Still unsupported: trigger offsets/local times, priorities, mutual exclusion, `min_interval`, audience segments, send windows and `frequency.min_gap_between_marketing_emails`.

## Frequency, quiet hours and links

`frequency.respect_global_cap: true` is allowed. The client sets, under **Agents setup → Email** (`/app/setup`, which overrides the package values from **Email editor → Sender → Sending limits and quiet hours**): store timezone (defaults to the Shopify store timezone), a global cap of `globalCapCount` commercial emails per `globalCapDays` days (0 = off) and quiet hours `HH:MM–HH:MM` (may cross midnight). A commercial send over the cap (for workflows that opt in) or inside quiet hours is **deferred** to the earliest allowed time, never dropped. Transactional sends ignore both. Settings are read only through `getEmailRuntimeSettings(shop)`.

At send time the app appends `utm_source=agency&utm_medium=email&utm_campaign=<workflow_id>&utm_content=<step_id>&amid=<message id>` to links on the store's own domain (`store.url` host, `www.` ignored), without overwriting existing parameters. Agents do not add UTMs.

## Templates and variables

`{{ v }}`, `{{ v | default: "x" }}`, `{{ v | url }}` (HTTPS only), `{{ v | money }}` (scope currency, then `store.currency`), `{{ v | date: "short" }}` / `"long"` (store timezone), a format filter followed by `| default`, and one loop form `{% for item in <cart|checkout|order>.line_items limit:N %}…{% endfor %}` (N 1–12, no nesting, fields `title`, `variant_title`, `quantity`, `price`, `image_url`, `url`; `variant_title` and `image_url` may be empty, so use `| default`). Declare every variable; `type: array` only for the trigger's own `line_items`. HTML output values are escaped. Exact semantics and golden outputs: `contracts/agency/email/render-vectors.json`.

Built-ins per trigger are listed in the profile's `variables` section (global: customer id/email/first name, store name/url/postal address/timezone, unsubscribe and preferences URLs; plus the trigger scope's values such as `order.number`, `order.status_url`, `order.line_items`, `fulfillment.tracking_url`, `inventory.product_url`, `product.title`). A required variable the runtime does not supply makes every send exit, so the agent rejects it. Commercial HTML must reference `unsubscribe_url`, `preferences_url` and `store.postal_address`.

## Error policy and lifecycle

`error_handling` must be exactly the profile's canonical block (3 attempts, exponential from `PT1M`, `late_wake` `PT6H` then `exit`, idempotency key `{workflow_id}:{step_id}:{<scope>.id}`). Runtime behaviour:

- Provider 429/5xx retry with exponential backoff honouring `Retry-After`; after the third attempt the step is **held**. Other errors fail after three attempts.
- A step more than six hours late is recorded as **expired**, listed on **Email automation**, and can be re-queued by the client.
- A step left `processing` longer than the 10-minute lease is reclaimed; if a provider submission had started without an acknowledgement it is held for review instead of being replayed.
- Publishing pauses sending but keeps queued work: running enrollments stay pinned to the revision they started on (`EmailAutomationPackageRevision`) and resume on activation; new enrollments use the newest published revision.

## Protected customer data

Customer, order and fulfillment webhooks and the eligibility lookup need `read_customers`, `read_orders`, `read_fulfillments` and `read_inventory` (already requested in `shopify.app.toml`) plus Shopify's protected customer data approval. Shopify returns only the last 60 days of orders without `read_all_orders`, so win-back thresholds above 60 days need that additional approval.
