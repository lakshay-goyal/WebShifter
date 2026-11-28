# Email agent → boilerplate runtime profile v2 (`email/2`)

The authoritative, machine-readable profile is [`agents/contracts/email/runtime-profile.v2.json`](../../contracts/email/runtime-profile.v2.json). The kit validates against it (`validate runtime`, rules RT-01 … RT-19) and both plugin runtimes test their allow-lists against the vendored copy. This page is a summary; when they disagree, the JSON wins.

Workflow: client requirements → profile and plan approval (plan carries `runtime_profile: "email/2"`) → canonical workflows, copy, MJML → audit and release approval → `export-plugin` (or headless `build`) → the client imports the starter package as a **draft** in their admin, edits it visually or as JSON, and publishes. No model runs per customer event.

## Bundle

`agency-email-bundle/v1`: `{ schema, meta?, workflows, emails: { <email_id>: { subject, html, text } } }`, workflow `schema_version: 1-0-0`. Optional `meta`: `tenant`, `package_revision` (`sha256:` of the RFC 8785 canonical JSON without `meta`), `agent {name, version}`, `generated_at`, `runtime_profile`. `export-plugin` writes `status: "validated"` only for workflows that pass the kit validation **and** the runtime-profile check; plugins accept bundles with or without `meta`. Limits: 30 workflows, 30 linear steps (`wait`, `send_email`, `exit`), 100 emails, 500,000 characters per part, 5 MB, waits 1 s–30 days (30 days in total).

## Triggers

| Trigger | Scope | Notes |
|---|---|---|
| `customer.login`, `customer.created`, `customer.subscribed` | customer | created: Shopify `customers/create`, Woo `user_register` / `woocommerce_created_customer`; subscribed: consent change |
| `cart.abandoned`, `checkout.abandoned` | cart / checkout | derived after the client inactivity setting; entry filter `line_items_count gt 0`; commercial; order exit allowed |
| `order.placed` | order | Shopify `orders/create`, Woo checkout (guests included) |
| `fulfillment.shipped` | fulfillment | Shopify `fulfillments/create`, Woo status `completed` |
| `customer.inactive` | customer | daily scan; `trigger.derivation.inactive_days` 30–365 required; order exit allowed |
| `customer.unengaged` | customer | daily scan of opens/clicks; `trigger.derivation.unengaged_days` 30–365 required |
| `customer.birthday` | customer | daily; Shopify metafield `facts.birth_date`, WP user meta `birth_date` |
| `inventory.back_in_stock` | inventory | notify-me subscription captured by the storefront endpoint; fires on 0 → >0 |
| `product.viewed` | product | browse abandonment from the view beacon (identified customers); suppressed by a cart or order with the product |

Every other catalogue event is unsupported: the planner marks it `blocked_on_runtime` at Gate 2 (PLAN-13).

## Conditions and policy

- Guard: `all` of `consent.marketing_email eq true` (required for commercial, forbidden for transactional) and `recipient.suppressed eq false`. Suppression states `unsubscribed`, `bounced`, `complained`.
- `entry.dedupe_key: <scope>.id`, `reentry.policy: once_per_subject`. Exit: only the canonical customer-wide `order_placed` (since `trigger_time`, match `customer.id`) on triggers that allow it.
- Unsupported: `send_window`, `priority`, `mutually_exclusive_with`, `audience.segment`, `min_gap_between_marketing_emails`, `min_interval`, `trigger.offset`, `at_local_time`.
- `frequency.respect_global_cap: true` is allowed: the client's global cap (N marketing emails per D days) and quiet hours (store timezone) **defer** sends, never drop them.
- `error_handling` is exactly: `missing_required_variable: skip_send_and_exit`; 3 attempts, exponential from `PT1M`, then `exit`; `late_wake: {max_lateness: PT6H, then: exit}`; `idempotency_key: {workflow_id}:{step_id}:{<scope>.id}`. The runtime records jobs more than 6 h late as `expired` (re-queueable from admin), reclaims `processing` jobs after a 10-minute lease, retries 429/5xx honouring `Retry-After`, and pins running enrollments to the revision they started on.

## Templates and variables

`{{ v }}`, then at most one of `| url` (HTTPS only), `| money` (scope currency), `| date: "short"|"long"` (store timezone), then optionally `| default: "text"`; and `{% for item in cart|checkout|order.line_items limit:N %}…{% endfor %}` (N ≤ 12, no nesting; `title`, `variant_title`, `quantity`, `price`, `image_url`, `url`). No `if`, `upcase` or `truncate`. Output is HTML-escaped. Golden cases: `agents/contracts/email/render-vectors.json`; reference renderer: `kit/lib/runtime-render.mjs`.

Declare only runtime built-ins for the trigger (`variables.global` and `variables.by_trigger` in the profile). A variable the runtime never supplies — for example `store.collection_url` — exits **every** send at send time (RT-12). Required variables must be guaranteed (RT-13); anything that can be empty needs `| default` (RT-14). Commercial HTML must reference `store.postal_address`, `unsubscribe_url` and `preferences_url`. The runtime adds `utm_source=agency&utm_medium=email&utm_campaign=<workflow_id>&utm_content=<step_id>&amid=<message id>` to store-domain links at send time; agents never add UTMs.
