# Email automation on WordPress

This is the WordPress counterpart of the Shopify guide `shopify-boilerplate/docs/email-automation.md`. The agency builds the integration once and includes it in selected client projects. Each client owns its repository, database, domain and sending credentials. There is no AI call at send time.

Two email tiers exist, and a client gets one of them:

- **Email Automation** (`modules/email-automation`, one-time). The client edits and publishes sequences in WordPress, and WordPress sends them.
- **Email Agent Premium** (`modules/email-agent-premium`). An agency service plans and sends. WordPress supplies events and data.

Both depend on **marketing-data** (`modules/marketing-data`), the tier-neutral engine. It holds consent, suppression, email history, verified events and the signed storefront bridge.

## How the repositories work together

`email_agent` authors the package: workflow JSON in `workflows/`, subjects in `content/<email_id>.en.content.json`, and `templates/<email_id>/en/email.html` plus `email.txt`. Read [the runtime profile](email-runtime-profile.md) before generating one. WordPress verifies events, stores delayed steps, rechecks consent and suppression, renders approved variables and sends.

## Event wiring

| Workflow event | Source on WordPress | Who receives it |
| --- | --- | --- |
| `customer.login` | `wp_login` | One-time |
| `customer.created` | `user_register` / `woocommerce_created_customer` | Both tiers |
| `customer.subscribed` | Account opt-in checkbox; or the signed bridge | One-time; premium (consent change, or bridge) |
| `cart.abandoned`, `checkout.abandoned` | Signed-in cart or checkout activity, then the inactivity delay | One-time |
| `order.placed` | Classic and Store API checkout; payment complete | Both tiers |
| `fulfillment.shipped` | `woocommerce_order_status_completed` | Both tiers |
| `customer.inactive`, `customer.unengaged` | One-time daily scan | One-time |
| `customer.birthday` | One-time daily scan; marketing-data daily scan when the one-time module is absent | Both tiers |
| `inventory.back_in_stock` | Notify-me list, fired when stock returns | Both tiers |
| `product.viewed` | Signed-in beacon; or the signed bridge | One-time (browse abandonment); premium (consented customers) |

### The tier-neutral action

marketing-data fires one action for every verified event, in every tier:

```php
do_action('agency_marketing_verified_email_event', $event, $userId, $subject, $values, ['source' => $source]);
```

`$source` is `woocommerce`, `signed-rest`, `custom-hook` or `email-automation`. Email Automation enrolls `signed-rest` events from this action. It skips the others because it already captures them itself. Email Agent Premium maps the events it understands to its own kinds (`order.placed`, `subscribed`, `viewed`, `back_in_stock`, `birthday`). This replaces the Shopify engine's optional plugin hook fan-out. The older hooks still work: `agency_email_automation_event` (custom server code) and `agency_email_premium_verified_event`.

Events are checked with the Shopify rules. They need a known event name, a user ID, a safe subject (`customer:<id>` for account events) and values that stay inside the event's scope.

## Headless storefronts: the signed bridge

A headless storefront's **server** can send events. A browser never can, because it would need the secret. The contract is the same as Shopify's, so one signer works on both platforms.

| Route | Body cap | Body |
| --- | --- | --- |
| `POST /wp-json/agency-marketing/v1/events` | 64 KB | `{"customerId":"42","event":"order.placed","subject":"order:1001","timestamp":1764936000000,"values":{"order.id":"1001"}}` |
| `POST /wp-json/agency-marketing/v1/notify-me` | 4 KB | `{"customerId":"42","productId":118,"variantId":121,"timestamp":1764936000000}` |
| `POST /wp-json/agency-marketing/v1/product-view` | 8 KB | `{"customerId":"42","productId":118,"timestamp":1764936000000}` |

Rules:

- Header `X-Agency-Email-Signature`: the hex HMAC-SHA256 of the exact raw body, keyed with the bridge secret.
- `timestamp` is in milliseconds and must be within 5 minutes of the server clock.
- `customerId` is the WordPress user ID that your server resolved from its own session. Never take it from the browser.
- Optional `shop`: when present it must equal this site's host name.
- Optional `id`: a replay of the same `id` (or of the same signature, when there is no `id`) gets `{"duplicate":true}` and is not processed again for 15 minutes.
- Storefront events only: `customer.login`, `customer.created`, `customer.subscribed`, `cart.updated`, `checkout.started`, `order.placed`, `product.viewed`.

Answers: 200 when accepted. 404 when no bridge secret is set (the bridge is off). 401 for a bad signature. 413 for a body over the cap. 400 for stale, malformed or unknown-customer requests.

Generate the secret in **Agency Agents → Setup → Email → Generate bridge secret**. It is shown once and stored encrypted. Agencies can set `AGENCY_MARKETING_DATA_BRIDGE_SECRET` as a default instead.

Signing on a Node storefront server:

```js
import { createHmac } from "node:crypto";
const body = JSON.stringify({ customerId: String(userId), event: "order.placed", subject: `order:${orderId}`, timestamp: Date.now(), values: { "order.id": String(orderId) } });
await fetch(`${WP_ORIGIN}/wp-json/agency-marketing/v1/events`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-agency-email-signature": createHmac("sha256", BRIDGE_SECRET).update(body).digest("hex") },
  body,
});
```

The signed-in storefront routes `agency-email/v1/notify-me` and `agency-email/v1/product-view` (cookie and REST nonce) still exist for classic themes.

## Client delivery

1. Scaffold the client repository and choose its triggers before the agent authors anything. Complete the agent's review gates.
2. Validate the package: `php modules/email-automation/bin/validate-email-workflow-package.php /private/path/to/package`. Export it as one bundle with `--out /private/path/bundle.json`. The file is written with mode 0600. An existing file is kept unless you add `--force`. A package that fails validation writes nothing.
3. Select `email-automation` (or `email-agent-premium`) in the client composition and run `bun run agency sync`.
4. Enter the Resend key, webhook secret, sender details, timezone, quiet hours, global cap and bridge secret in **Agency Agents → Setup → Email**. See [client setup](client-setup.md).
5. Open the email editor. It has four tasks:
   - **Templates**: a template library. Each card opens a workbench with the edit form and a live preview. Imported HTML gets editable content blocks and editable link destinations. Raw HTML and plain text sit under "Advanced HTML and plain text".
   - **Sequences**: wait times are shown in days, hours or minutes.
   - **Sender settings**: links to Setup → Email for quiet hours and the cap.
   - **Publish & history**: publish, restore and activate.
   The browser warns before you leave with unsaved edits. Edited HTML and links are checked again on the server when you save. Read [the editor guide](email-editor.md).
6. Run a real server cron for Action Scheduler / WP-Cron.
7. Test sign-in, classic and block checkout, consent withdrawal, purchase cancellation, unsubscribe links and real delivery before launch.

## Suppression

Commercial email needs current opt-in. Suppression blocks **all** automated email to a customer.

- Automatic: Resend bounce, complaint and suppression events, and premium feedback.
- Owner: the Marketing History screen → Email suppression (a user ID or an email; guests work too), or Users → Edit user → Automated email. Both need marketing access and a valid nonce.
- In code: `EmailCustomerSignals::suppress($userIdOrEmail, 'owner')` and `EmailCustomerSignals::unsuppress($userIdOrEmail)`.

Suppressing fires `agency_email_customer_suppressed`. Email Automation then cancels the customer's pending Action Scheduler or WP-Cron steps. Removing a suppression does not opt anyone back in.

## Operations and boundaries

Steps are deduplicated per workflow, customer and subject, and pinned to their package revision. Transient errors retry three times, and late work is recorded as expired and can be re-queued from the editor. Privacy export and erasure cover this feature's records (see [marketing history](marketing-history.md)).

Like Shopify, there is no durable storefront outbox. If the storefront server crashes before it signs and sends, the event is lost. Retry with the same body and `id` on 5xx answers.

Local checks are listed in [the verification record](email-automation-verification.md). They use boundary doubles. Live WooCommerce checkout, cron and mailbox delivery are per-client acceptance evidence.
