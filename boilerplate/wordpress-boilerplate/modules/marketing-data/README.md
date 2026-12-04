# Customer Marketing History

Durable email snapshots/events, signed Resend callbacks, reporting, verified WhatsApp account linking, privacy lifecycle and delegated marketing access. Read [the full setup and data guide](../../docs/marketing-history.md). This module is selected automatically as a dependency of email or WhatsApp automation. It does not enable live sending on its own.

| Setting | Default | Purpose |
| --- | --- | --- |
| `resend_api_key` | empty | Sensitive API credential; optional API delivery and incoming content retrieval. `AGENCY_MARKETING_DATA_RESEND_API_KEY`. |
| `webhook_secret` | empty | Sensitive per-site `whsec_` callback secret. `AGENCY_MARKETING_DATA_WEBHOOK_SECRET`. |
| `bridge_secret` | empty | Sensitive HMAC secret for the signed storefront bridge (`agency-marketing/v1/events`, `/notify-me`, `/product-view`). Blank turns those routes off. Set it in Agency Agents → Setup → Email → Generate bridge secret, or `AGENCY_MARKETING_DATA_BRIDGE_SECRET`. |
| `tracking_state` | unknown | Declares provider tracking enabled/disabled/unknown after provider configuration. |

Administrator history settings own retention (365 days by default). Explicit grants use `manage_agency_marketing`; they do not grant administrator or connection-credential access. The module creates its own indexed InnoDB table on init, installs bounded minute/hourly workers, and registers real signature permission callbacks and WordPress privacy exporters/erasers.

## Verified email events (every email tier)

`EmailVerifiedEvents::dispatch()` fires one action for every verified email event:

```php
do_action('agency_marketing_verified_email_event', $event, $userId, $subject, $values, ['source' => $source]);
```

- Sources: `woocommerce` (order placed or paid, order completed, account created, back in stock), `signed-rest` (the signed bridge below), `custom-hook` (the older `agency_email_automation_event` action) and `email-automation` (events the one-time module derived itself).
- Email Automation (one-time) enrolls only `signed-rest` events here. It already captures native WooCommerce events itself.
- Email Agent Premium maps `order.placed`, `customer.subscribed`, `product.viewed` (consented customers only), `inventory.back_in_stock` and `customer.birthday` to its own event kinds. Before this, nothing fired its hook, so premium-only sites got no order, back-in-stock or birthday events.
- Without the one-time module, this module also consumes back-in-stock waiting lists and runs a daily birthday scan (`agency_marketing_verified_events_daily`).
- Events are checked with the same rules as Shopify's `isWellFormedEmailEvent`, using WordPress user IDs.

## Signed storefront bridge (headless)

A headless storefront's server can call `POST /wp-json/agency-marketing/v1/events`, `/notify-me` and `/product-view`. The contract matches the Shopify engine, so one signer works for both:

- Header `X-Agency-Email-Signature`: hex HMAC-SHA256 of the exact raw body, keyed with `bridge_secret`. Compared with `hash_equals`.
- The body carries `timestamp` in milliseconds. It must be within 5 minutes.
- Body caps: 64 KB (`/events`), 4 KB (`/notify-me`), 8 KB (`/product-view`). Larger bodies get 413.
- No secret: 404. Bad signature: 401. Stale, malformed or wrong `shop`: 400.
- A replay (same `id`, or the same signature when there is no `id`) is answered with `{"duplicate":true}` and not processed again for 15 minutes.
- `customerId` is the WordPress user ID. The browser never holds the secret or chooses the customer.

See [docs/email-automation.md](../../docs/email-automation.md) for payload examples.

## Suppression

- `EmailCustomerSignals::suppress($userIdOrEmail, 'owner')` and `unsuppress()`. Guests (no account) are suppressed through their guest record's `suppressed` flag.
- Suppressing fires `agency_email_customer_suppressed` ($userId or guest email, $reason). Email Automation cancels that customer's pending Action Scheduler / WP-Cron steps.
- Owners can suppress from Tools → Marketing History (`suppress` / `unsuppress` intents) or from Users → Edit user → Automated email. Both check marketing access and a nonce.
- Removing a suppression does not opt anyone back in to marketing email.

## Privacy export and erasure

Tools → Export/Erase Personal Data covers email history, incoming queries, email preferences, scheduled steps, back-in-stock alerts and WhatsApp history.

- WhatsApp history is found two ways: conversations linked to the account, and conversations whose number matches the customer's phone. Phones compare on their last 10 digits, like Shopify, so `+1 (555) 010-2000` matches `5550102000`.
- A registered customer's phone comes from the account (billing and shipping phone). A guest has no account, so the phone comes from their 50 most recent orders. A guest who ordered and then chatted on WhatsApp is exported and erased too.
- Back-in-stock alerts are exported per product. Erasing takes the customer off every product waiting list, not only the account's own list.
- `CustomerMarketingPrivacyRequests::customerPhoneDigitsForEmail()` is the shared helper. Agency Agents uses it for agent activity.

Tests: `php modules/marketing-data/tests/email-suppression-and-signed-bridge-tests.php`, `php modules/email-agent-premium/tests/premium-only-verified-event-route-tests.php`, `php modules/marketing-data/tests/customer-marketing-privacy-requests-tests.php`, `php modules/marketing-data/tests/email-engagement-and-account-linking-regression-tests.php`; email and WhatsApp suites; module/all-module lint; composition validation; PHP syntax and native isolated integration. No test sends real mail or Meta messages.

## Source navigation

The stable `marketing-data.php` entry loads the named WordPress implementation in `src/`. Edit source here, then regenerate the client module loader.

| Source | Responsibility |
| --- | --- |
| [customer-marketing-history-dashboard.php](src/customer-marketing-history-dashboard.php) | Render customer history/report screens and handle permission-checked exports, linking, retention and deletion. |
| [customer-marketing-history-wordpress-plugin.php](src/customer-marketing-history-wordpress-plugin.php) | Register signed email callbacks, incoming/retention jobs, account linking and WordPress privacy hooks. |
| [customer-marketing-report-queries.php](src/customer-marketing-report-queries.php) | Apply customer/date/workflow filters and query retained email histories, incoming queries and WhatsApp selections. |
| [email-customer-signals.php](src/email-customer-signals.php) | Consent, suppression (owner and feedback), cart/checkout activity and order-time signals, plus the user-profile suppression control. |
| [email-verified-event-dispatcher.php](src/email-verified-event-dispatcher.php) | Tier-neutral verified email events: native WooCommerce sources, back-in-stock lists, daily birthdays and the shared action. |
| [email-storefront-signed-rest-endpoints.php](src/email-storefront-signed-rest-endpoints.php) | Signed storefront bridge: HMAC check, freshness, replay guard and the three REST routes. |
| [email-message-history-ledger.php](src/email-message-history-ledger.php) | Persist rendered email snapshots and idempotent engagement events, reconcile early callbacks and erase retained content. |
| [incoming-email-query-receiver.php](src/incoming-email-query-receiver.php) | Capture receiving metadata and retrieve pending incoming email bodies with bounded retries. |
| [marketing-dashboard-permissions.php](src/marketing-dashboard-permissions.php) | Check marketing staff grants, administrator-only operations and authorized dashboard access. |
| [marketing-history-record-repository.php](src/marketing-history-record-repository.php) | Read and write indexed marketing records with database transactions and tenant/site isolation. |
| [whatsapp-customer-account-linking.php](src/whatsapp-customer-account-linking.php) | Issue expiring signed-in customer codes and consume them to link an authenticated account to a WhatsApp contact. |

Browser editor files live in `assets/`; regression checks live in `tests/`; package validation/export tools live in `bin/` where present. Use `bun run code:find report` from the root. Read [the naming guide](../../docs/code-organization-and-naming.md).
