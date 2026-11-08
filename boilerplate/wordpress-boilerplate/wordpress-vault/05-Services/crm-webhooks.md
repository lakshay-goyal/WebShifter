---
title: "CRM Webhooks service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Outbound JSON webhooks for orders, users, forms and published content, with HMAC signatures, background retries and a private delivery log."
sources: ["http"]
repo_paths: ["modules/crm-webhooks/module.json", "modules/crm-webhooks/README.md", "modules/crm-webhooks/crm-webhooks.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# CRM Webhooks service

## Responsibility and activation

Outbound JSON webhooks for orders, users, forms and published content, with HMAC signatures, background retries and a private delivery log.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `false`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show crm-webhooks` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `false` |  | Dispatch outbound webhooks. Leave off until at least one endpoint and secret are configured. |
| `endpoints` | array | `[]` | sensitive=true | Array of {url, secret, events, headers?} objects. Secrets are masked by the CLI and are never logged or written to delivery logs. |
| `events` | array | `["order.created", "order.status_changed", "user.registered", "form.submitted", "post.published"]` |  | Global allowlist. An event is emitted only when it is listed here and subscribed to by an endpoint. |
| `timeout` | integer | `10` | minimum=1; maximum=60 | Seconds allowed for each delivery request. |
| `retries` | integer | `3` | minimum=0; maximum=10 | Retry attempts after the initial delivery fails. |
| `retry_delay` | integer | `300` | minimum=30 | Base delay in seconds. Each retry doubles the delay: 300, 600, 1200 and so on, capped at six hours. |
| `signing_header` | string | `"X-Agency-Signature"` |  | Header name carrying the HMAC-SHA256 signature. Custom endpoint headers cannot override it. |
| `user_agent` | string | `"AgencyWebhooks/1.0"` |  | User-Agent sent with every delivery so receivers can identify the source. |
| `log_retention_days` | integer | `14` | minimum=1 | Delete webhook delivery log entries older than this many days. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Coordinate event producers, private logs, cron/Action Scheduler, HMAC receivers, retries, idempotency, and privacy retention. See [[06-Integrations/Webhooks and Idempotency]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Trigger a real event, verify signature at receiver, simulate duplicate/timeout/500, and inspect retry/terminal result. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Sends small JSON events to one or more CRM/automation endpoints. Delivery is
asynchronous (WP-Cron or Action Scheduler), signed with HMAC-SHA256, retried with
backoff and recorded in the private `agency_webhook_log` post type.

The block is **disabled by default**. Configure at least one endpoint with an
events list and a strong secret, then enable it.

## Events

| Event | Fired by | Payload `data` |
| --- | --- | --- |
| `order.created` | `woocommerce_new_order` | `id`, `number`, `status`, `currency`, `total`, `subtotal`, `payment_method`, `items_count`, `customer_id`, `billing_email`, `billing_country`, `created_at` |
| `order.status_changed` | `woocommerce_order_status_changed` | Order payload plus `from`, `to` |
| `user.registered` | `user_register` | `id`, `login`, `email`, `display_name`, `roles`, `registered_at` |
| `form.submitted` | `agency_form_submitted` | `submission_id`, `form`, `fields`, `submitted_at`; secrets/passwords/tokens are removed. Accepts `($submissionId, $data)`, `($formId, $fields)`, `($submissionId, $formId, $fields)` or a single payload array |
| `post.published` | `transition_post_status` → `publish` | `id`, `title`, `url`, `type`, `author_id`, `published_at` |

Global allowlist: an event is emitted only if it appears in `events` **and** the
endpoint lists it. `test.ping` is special and is only available from the test
endpoint.

Filters: `agency_crm_webhooks_allowed_events`, `agency_crm_webhooks_data`,
`agency_crm_webhooks_order_payload`, `agency_crm_webhooks_user_payload`,
`agency_crm_webhooks_form_payload`, `agency_crm_webhooks_post_payload`.

## Payload shape

```json
{
  "id": "7b2c2f1e-6a1e-4b1a-9f7f-2f0b8c1d6a10",
  "event": "order.created",
  "occurred_at": "2026-11-08T10:31:02+00:00",
  "timestamp": 1794133862,
  "site": "https://store.example.test/",
  "data": {
    "id": 1042,
    "number": "1042",
    "status": "pending",
    "currency": "GBP",
    "total": 89.5,
    "subtotal": 84.5,
    "payment_method": "stripe",
    "items_count": 2,
    "customer_id": 17,
    "billing_email": "customer@example.test",
    "billing_country": "GB",
    "created_at": "2026-11-08T10:31:01+00:00"
  }
}
```

Headers:

```text
Content-Type: application/json; charset=utf-8
User-Agent: AgencyWebhooks/1.0
X-Agency-Event: order.created
X-Agency-Delivery: 7b2c2f1e-6a1e-4b1a-9f7f-2f0b8c1d6a10
X-Agency-Timestamp: 1794133862
X-Agency-Signature: sha256=<hex>
```

`id` / `X-Agency-Delivery` is the idempotency key. Reuse it to deduplicate
retries. `timestamp` is the delivery time used in the signature; `occurred_at`
is when the event happened. Retries keep the same delivery id and `occurred_at`
but sign a fresh timestamp so timestamp-tolerance checks keep working.

## Signature verification

The signed string is `<timestamp>.<raw-body>` and the header value is
`sha256=<hex>`. Compare with `hash_equals()`.

```php
<?php
$secret = getenv('CRM_WEBHOOK_SECRET');
$raw = file_get_contents('php://input');
$timestamp = $_SERVER['HTTP_X_AGENCY_TIMESTAMP'] ?? '';
$provided = $_SERVER['HTTP_X_AGENCY_SIGNATURE'] ?? '';

$expected = 'sha256=' . hash_hmac('sha256', $timestamp . '.' . $raw, $secret);

if (!hash_equals($expected, $provided)) {
    http_response_code(401);
    exit('bad signature');
}

// Reject replays outside a small window in production.
if (abs(time() - (int) $timestamp) > 300) {
    http_response_code(401);
    exit('stale');
}

$deliveryId = $_SERVER['HTTP_X_AGENCY_DELIVERY'] ?? '';
// Store $deliveryId before processing to make handling idempotent.
```

Node example:

```js
const crypto = require('node:crypto');
const expected = 'sha256=' + crypto
  .createHmac('sha256', process.env.CRM_WEBHOOK_SECRET)
  .update(`${req.headers['x-agency-timestamp']}.${rawBody}`)
  .digest('hex');
if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers['x-agency-signature']))) {
  return res.status(401).end();
}
```

Use the **raw** request body, not a re-serialised object.

## Delivery, retries and logging

- Initial delivery is scheduled with `wp_schedule_single_event()` (or
  `as_schedule_single_action()` when Action Scheduler is available). The
  triggering request never waits on a remote endpoint.
- Retries use exponential backoff: `retry_delay`, `2×`, `4×`, … capped at six
  hours. `retries` counts attempts **after** the first one.
- Success = HTTP 2xx. Network errors and non-2xx responses are retried.
- Each delivery is upserted into `agency_webhook_log` with event, redacted
  endpoint host, status (`delivered`, `retrying`, `failed`, `skipped`), response
  code and attempt count. No payloads, paths, query strings or secrets are stored.
- The log is a private CPT (`public` and `show_ui` false). Query it with
  `WP_Query`/`get_posts()` or expose it to staff with your own capability check.
- `log_retention_days` controls a daily prune of log entries. The prune job is
  scheduled once and is inert when the block is disabled.

## Test endpoint

`POST /wp-json/agency/v1/webhooks/test` requires `manage_options`.

```bash
curl -X POST https://store.example.test/wp-json/agency/v1/webhooks/test \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $WP_APP_PASSWORD" \
  -d '{"event":"test.ping","endpoint":"https://hooks.example.test/woocommerce"}'
```

- `event` defaults to `test.ping`. Any configured event name is also accepted.
- `endpoint` is optional; omit it to queue a test delivery to every endpoint.
- `test.ping` bypasses the event allowlist and subscriptions so you can validate
  signing without changing production event settings.
- Response is `202` with `{ok, event, queued, delivery, message}`. The actual
  result appears in the log.

## Security and privacy notes

- Endpoints can receive personal data (email, form fields). Confirm the
  receiver's retention policy and your privacy notice before enabling.
- Use HTTPS endpoints. The secret is not transmitted, but payloads contain
  personal data and the signature travels in plaintext over HTTP.
- Never commit real secrets to `agency.config.json`; use the client config or a
  secret manager, and rotate on staff changes.
- The block does not verify receiver certificates differently from WordPress
  defaults; keep `sslverify` enabled.
- Form payloads strip keys containing password, secret, token, card, CVV and
  authorization. Add stricter redaction with the payload filter if needed.
- Do not point endpoints at internal-only hosts unless you control the target;
  webhook URLs are trusted configuration, not user input.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `init` | 45 |
| `add_action` | `init` | 46 |
| `add_action` | `rest_api_init` | 47 |
| `add_action` | `woocommerce_new_order` | 51 |
| `add_action` | `woocommerce_order_status_changed` | 52 |
| `add_action` | `user_register` | 53 |
| `add_action` | `agency_form_submitted` | 54 |
| `add_action` | `transition_post_status` | 55 |

## Official sources

- [http](https://developer.wordpress.org/plugins/http-api/) · [[90-Sources/http]]

## Repository evidence

- [modules/crm-webhooks/module.json](<../../modules/crm-webhooks/module.json>)
- [modules/crm-webhooks/README.md](<../../modules/crm-webhooks/README.md>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
