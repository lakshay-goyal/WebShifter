# Deterministic email automation for future client builds

The agency builds the integration once and includes it in selected client projects. Each client owns its repository, deployment, database, domain and sending credentials. There is no runtime AI call or merchant subscription gate. A one-time agency fee does not pay future provider usage, hosting or maintenance.

## How the repositories work together

`email_agent` is the authoring workspace: discover the business, plan sequences, generate canonical workflow JSON, write MJML, compile HTML/text, validate, review and release. The client application is the execution system: verify events, persist delayed jobs, recheck the customer and consent, render approved variables and send through Resend.

The handoff is the **canonical output directory**, containing `workflows/*.workflow.json`, `content/<email_id>.en.content.json`, and `templates/<email_id>/en/email.html` plus `email.txt`. A Shopify notification `handoff/shopify` directory is a different target and must not be imported as this app's runtime package. Read [the runtime profile](email-runtime-profile.md) before asking the agent to generate a client package.

## Available event wiring

| Workflow event | Automatic source in this boilerplate | Eligibility |
| --- | --- | --- |
| `customer.login` | First authenticated account page view; once per customer/workflow | Customer Account API must verify the current buyer |
| `cart.abandoned` | Successful JSON `POST /api/cart`, followed by the configured inactivity delay (default one hour) | Verified current buyer; nonempty cart |
| `checkout.abandoned` | Standard Checkout links through `/email-automation/checkout`, then the configured inactivity delay (default one hour) | Verified current buyer; nonempty cart |
| `customer.created`, `customer.subscribed` | Webhooks `customers/create` and `customers/update` (email consent) | Shopify customer record; consent rechecked at send |
| `order.placed`, `fulfillment.shipped` | Webhooks `orders/create` and `fulfillments/create` (order line items via the Admin API) | Orders with a customer record |
| `customer.inactive`, `customer.unengaged`, `customer.birthday` | Daily scan: `POST /api/email-automation/worker?mode=derive` | See [the runtime profile](email-runtime-profile.md) |
| `inventory.back_in_stock` | Storefront server calls `subscribeAuthenticatedBackInStock` → `/api/email-automation/notify-me`; webhook `inventory_levels/update` | Verified current buyer |
| `product.viewed` | Storefront server calls `recordAuthenticatedProductView` → `/api/email-automation/product-view`, then the inactivity delay | Verified current buyer; carting or ordering the product cancels it |

Guests still browse, use carts and check out. Their events do not enter email automation. A storefront server signs bridge events with HMAC; the app accepts only its configured shop, fresh timestamps and verified identity format. Customer IDs and values must come from server-side commerce/session results, never browser input or email matching.

Bridge delivery retries transient errors three times with the same signed payload. A crashed storefront request or sustained app outage can still lose an event; review the event-failure logs and reconcile before declaring a campaign complete. There is no durable storefront outbox in v1.

New cart activity cancels older recovery jobs. Each send reloads current consent and the customer's latest order; an order since the initial activity stops recovery, including purchases made through accelerated checkout. Shop Pay, custom sections, native/mobile, theme storefronts and HTML cart form submissions need their own verified event capture before claiming complete trigger coverage. The built-in account trigger is an account-view event, not an exact OAuth callback event. Delayed sends retain the identity verified at entry; they do not require the buyer to stay logged in for days.

## Client delivery

1. Scaffold the separate client application from this boilerplate. Choose its triggers and confirm the runtime profile with the agent **before** authoring. Keep the package private and complete the email agent's profile, plan and release review gates. A `validated` field alone is not evidence of that review.
2. Export locally: `bun scripts/email-automation-export.mjs /private/path/to/outputs/client /private/path/to/bundle.json`. This checks runtime compatibility and file boundaries; it does not grant release approval. Unsupported packages fail without writing a bundle.
3. Configure the app, database and worker. Run `bun run --cwd apps/admin setup` in the client checkout to generate Prisma and apply migrations to that client's database. Use durable database storage. The follow-up runtime migration preserves the original migration, disables older packages and cancels their pending work; review and reimport before reactivation.
4. `shopify.app.toml` requests `read_customers`, `read_orders`, `read_fulfillments` and `read_inventory` and subscribes the email webhooks. Obtain the applicable protected customer data access, deploy configuration and reauthorize the installation. Activation checks the granted scopes against the triggers in the published package. Access follows [Shopify's customer data requirements](https://shopify.dev/docs/apps/launch/protected-customer-data).
5. Open **Email editor** as the authenticated store owner, import into a draft, edit content/design/sequences and sender settings, save, preview and publish. Imports preserve the current live package; explicit publication rotates the revision and pauses sending; queued steps stay pinned to the revision they started on and resume on activation. Then activate the published version through **Email automation**. See [the editor guide](email-editor.md). New packages do not automatically replay historical once-per-subject campaigns. Deactivation stops future sends; an already accepted provider request may finish.
6. Schedule authenticated `POST /api/email-automation/worker?shop=<shop>` at least once per minute, with `Authorization: Bearer <scheduler secret>` (generated in **Agents setup → Scheduler**; `EMAIL_AUTOMATION_WORKER_SECRET` is an optional agency default), and `POST /api/email-automation/worker?shop=<shop>&mode=derive` once a day for win-back, sunset and birthday enrollments. Each delivery invocation handles up to 20 due steps. Larger volumes require an appropriately sized dedicated worker and queue. `scripts/agency-scheduler.mjs` runs these jobs; see [client setup](client-setup.md#scheduler).
7. Verify real sign-in, guest exclusion, cart updates, standard/accelerated checkout, consent withdrawal, purchase cancellation, unsubscribe links, provider delivery and privacy deletion in a development store before client launch. This repository's local tests use simulated customers and delivery.

For legacy packages without published editor settings, optional app-server `EMAIL_AUTOMATION_INACTIVITY_DELAY_SECONDS` sets the client's abandonment threshold (default `3600`, range 1–2592000 seconds). Workflow waits are additional delays after this threshold.

The client enters the Resend key, webhook secret, sender, store details, timezone, limits and the bridge secret in **Agents setup** (`/app/setup`); see [client setup](client-setup.md). Precedence per field: setup value > published package `delivery` > app-server environment default. The app-server variables below are optional agency defaults; `EMAIL_AUTOMATION_SHOP` is no longer required and only binds the environment secrets to one shop: `EMAIL_AUTOMATION_SHOP`, `EMAIL_AUTOMATION_BRIDGE_SECRET`, `EMAIL_AUTOMATION_WORKER_SECRET`, `RESEND_API_KEY`, `EMAIL_AUTOMATION_FROM`, `EMAIL_AUTOMATION_STORE_NAME`, `EMAIL_AUTOMATION_STORE_URL`, `EMAIL_AUTOMATION_POSTAL_ADDRESS`, `EMAIL_AUTOMATION_PREFERENCES_URL`. The preference URL must lead to the client's real consent settings; Shopify supplies each customer's marketing unsubscribe URL. Use a verified sending domain and different random bridge/worker secrets.

Storefront-server variables: `EMAIL_AUTOMATION_SHOP`, `EMAIL_AUTOMATION_BRIDGE_SECRET`, `EMAIL_AUTOMATION_APP_URL` (HTTPS app origin). The bridge secret must equal the one generated once in **Agents setup → Email**. These values are server-only. Never prefix bridge secrets with `PUBLIC_`.

## Execution, operations and boundaries

Commercial messages need current `SUBSCRIBED` state, a postal address and working HTTPS preference/unsubscribe URLs. Authentication is not marketing consent. The owner can locally suppress a customer in the app. Resend also [suppresses hard bounces and complaints](https://resend.com/changelog/suppression-list-support). Local suppression state does not override Shopify's opt-in requirement.

Jobs are claimed atomically, deduplicated per customer/workflow/subject/step, and tied to a package revision. Transient delivery errors retry three times total with 1- and 2-minute backoff (provider 429/5xx honour `Retry-After`, then the step is held) and the same provider idempotency key. Work more than six hours late is recorded as `expired` and can be re-queued from **Email automation**. Commercial sends inside quiet hours or over the opt-in global cap are deferred. Store-domain links get UTM and `amid` parameters at send time. Work outside the provider dedupe window is held. A `processing` job older than the 10-minute lease returns to the queue if no submission started; a started but unacknowledged submission is held for review, never blindly replayed. Provider acceptance is not proof of inbox delivery. Retain dedupe records for the campaign lifetime; choose retention/export rules for jobs, event metadata, database backups and provider logs for each client.

Customer and shop redaction webhooks delete this feature's customer state; uninstall deactivates packages and cancels jobs. `customers/data_request` stores an export with this feature's jobs, activity, suppressions, back-in-stock subscriptions, email history and agent events; the store owner downloads it at `/app/privacy-exports`. Avoid putting unnecessary personal data in event values.

Disable overlapping native Shopify notifications before activating equivalent transactional flows. Password-reset and other native authentication notifications continue to use their existing platform mechanisms. This integration is an app feature for this headless boilerplate, not an App Store plugin that can run a background worker inside a Shopify theme.

Local checks: `bun test tests/email-automation`, admin/storefront typechecks and builds. Production Shopify installation, real mailbox rendering and delivery are separate acceptance evidence.

## Marketing history update — 2026-11-22

See [marketing history and reporting](marketing-history.md) for engagement events, staff grants, verified customer linking, retention and approved-template campaigns. Earlier local verification records describe their original scope; they do not certify this update or live provider activation.
