# Email agent → WordPress runtime profile v2 (`email/2`)

The machine-readable profile is [`contracts/agency/email/runtime-profile.v2.json`](../contracts/agency/email/runtime-profile.v2.json). It is vendored byte-identically from `agents/contracts/email/` by `node agents/contracts/sync.mjs` (`--check` fails on drift); never edit the vendored copy. This page summarises how the WordPress module (`modules/email-automation`) executes it. When this page and the JSON disagree, the JSON wins.

No model runs inside WordPress. The email agent authors static workflow JSON and compiled HTML/text; the plugin executes customer events deterministically. The client imports a bundle in **Tools → Email Marketing**, edits it, publishes it and then activates sending.

## Accepted bundle

- `schema: "agency-email-bundle/v1"`, workflows with `schema: urn:emailkit:workflow`, `schema_version: 1-0-0` and `status: validated`. The status is a runtime gate, not proof of agency release approval.
- Optional `meta` (`tenant`, `package_revision` `sha256:<64 hex>`, `agent.name`/`agent.version`, ISO `generated_at`, `runtime_profile` `email/1` or `email/2`). Bundles with or without `meta` are accepted; the plugin checks field formats only (it does not recompute the revision hash). Unknown authoring fields on workflows are ignored.
- An import always lands in the **draft**; it never publishes or activates.
- Limits: 30 workflows, 30 steps per workflow, 100 emails, 500,000 bytes per template, 5 MB published bundle, waits 1 second to 30 days, linear acyclic `wait` / `send_email` / `exit` chains.

## Triggers and where WordPress captures them

| Trigger | Scope | Source in WordPress/WooCommerce |
| --- | --- | --- |
| `customer.login` | customer | `wp_login` |
| `customer.created` | customer | `user_register` and `woocommerce_created_customer` (one signup enrolls once: subject `customer:<id>`) |
| `customer.subscribed` | customer | account consent opt-in transition |
| `cart.abandoned` / `checkout.abandoned` | cart / checkout | signed-in cart update / checkout page, then the inactivity delay without newer activity |
| `order.placed` | order | classic and Store API checkout; signed-in owners, and **guests by billing email** |
| `fulfillment.shipped` | fulfillment | `woocommerce_order_status_completed` |
| `customer.inactive` | customer | daily scan: last order exactly `trigger.derivation.inactive_days` (30–365) days ago; subject `customer:<id>:<lastOrderId>` |
| `customer.unengaged` | customer | daily scan of the delivery log: commercial sends for N days (`unengaged_days`, 30–365) with no open or click; subject `customer:<id>:<window start date>` |
| `customer.birthday` | customer | daily scan of user meta `birth_date` (`YYYY-MM-DD`) in the store timezone; subject `customer:<id>:<year>`; Feb 29 birthdays run on Feb 28 in non-leap years |
| `inventory.back_in_stock` | inventory | `POST /wp-json/agency-email/v1/notify-me {product_id}` (signed-in, `X-WP-Nonce`), fired when stock status becomes `instock` (`woocommerce_product_set_stock_status` / `woocommerce_variation_set_stock_status`); one email per subscription |
| `product.viewed` | product | `POST /wp-json/agency-email/v1/product-view {product_id}` (signed-in), then the inactivity delay; suppressed when the product is carted or ordered afterwards |

`trigger.derivation` is accepted only for the three daily triggers (descriptive `from`/`absent`/`window`/`description` keys are ignored). Every other catalogue event is rejected; the email agent marks it `blocked_on_runtime`.

Guest orders: commercial workflows need explicit checkout opt-in (the classic checkout shows an unchecked box; consent is stored per address in `agency_email_guest_<sha256>`). Transactional workflows (for example order confirmation or shipping) do not need marketing consent. Guests get a signed guest unsubscribe link. The Store API (block) checkout does not render the guest opt-in box; add it in the client's block checkout if guest marketing is required.

## Templates

`{{ v }}`, `| default: "x"`, `| url` (HTTPS only), `| money` (scope currency, then `store.currency`), `| date: "short"|"long"` (store timezone), and one loop `{% for item in <cart|checkout|order>.line_items limit:N %}…{% endfor %}` with N 1–12, no nesting, item fields `title`, `variant_title`, `quantity`, `price`, `image_url`, `url`. HTML values are escaped (`'` → `&#39;`). The renderer (`src/email-runtime-template-renderer.php`) passes every case in `contracts/agency/email/render-vectors.json`, as do the agent preview and the Shopify renderer.

Built-in values per trigger are listed in the profile's `variables` block. The Woo adapters supply `order.id/number/status_url/total_price/currency/created_at/line_items`, cart/checkout snapshot values with `line_items`, `fulfillment.*` (tracking from the WooCommerce Shipment Tracking meta when present), `inventory.*`, `product.*`, `customer.last_order_at`, `customer.days_since_last_order`, `customer.last_engaged_at`, `customer.birth_date`, plus `store.timezone` and `store.currency`. Missing required values skip the send (recorded as `skipped` with the reason).

## Frequency, quiet hours and links

`get_email_runtime_settings()` (in `src/email-runtime-settings-and-send-policy.php`) is the only settings boundary. Module settings: `timezone` (empty = site timezone), `global_cap_count` (0 = off, max 50), `global_cap_days` (1–30, default 7), `quiet_hours_start` / `quiet_hours_end` (`HH:MM`, may cross midnight).

- Quiet hours apply to every commercial send; a send due inside the window is rescheduled to the window end.
- `frequency.respect_global_cap: true` limits that workflow's sends to the global cap per customer across workflows; an over-cap send is rescheduled to when the cap frees. Every commercial send counts. Transactional sends are never deferred.
- At send time, links on the store's own domain get `utm_source=agency&utm_medium=email&utm_campaign=<workflow_id>&utm_content=<step_id>&amid=<message id>`. Existing parameters are preserved. Agents do not add UTMs.

## Reliability

- Three attempts total. SMTP rejection and provider HTTP 429/5xx retry (Retry-After honoured, else 1 then 2 minutes); after the third attempt the step is `held`. A network exception during submission is ambiguous and is held for operator review, never replayed.
- A step left `pending` longer than the 10-minute lease is reclaimed by the maintenance job; a stale `submitting` step is held.
- A job more than six hours late is recorded as **expired** (marketing history record kind `email-expired`) and listed under **Tools → Email Marketing → Expired email jobs** with a **Re-queue** button.
- Republishing no longer orphans running work: enrollments stay pinned to the published revision they started on (`agency_email_revision_<id>`). Pausing sending, or disabling/removing the workflow in the live revision, still stops them. Legacy `package_path` packages have no stored revisions, so replacing their files still invalidates queued work.
- Cart and checkout activity keeps one user meta record per customer and one pending derivation action per customer and scope; no per-update options or actions. The daily job removes finished step records older than 31 days (and the pre-v2 string states), expired recovery dedupe keys and expired-job records older than 30 days. Once-per-customer dedupe keys are kept.

## Canonical `error_handling`

```json
{
  "missing_required_variable": "skip_send_and_exit",
  "send_failure": {"retry": {"max_attempts": 3, "backoff": "exponential", "initial": "PT1M"}, "then": "exit"},
  "late_wake": {"max_lateness": "PT6H", "then": "exit"},
  "idempotency_key": "{workflow_id}:{step_id}:{<scope>.id}"
}
```

Use the trigger's scope from the table above (for example `{fulfillment.id}`, `{inventory.id}`). `late_wake.then: exit` is still the only accepted value; the runtime records the late job as expired instead of dropping it.

## Tests

```bash
php modules/email-automation/tests/email-runtime-contract-vector-tests.php   # render + link vectors, profile allow-lists, agent fixtures
php modules/email-automation/tests/email-runtime-v2-regression-tests.php     # includes the editor and runtime suites
```

Without local PHP: `docker run --rm -v "$PWD":/app -w /app php:8.3-cli php <file>`. These use WordPress boundary doubles; they do not certify a live WooCommerce store, cron or mailbox delivery.
