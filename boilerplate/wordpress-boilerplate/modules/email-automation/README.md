# Email automation

An optional must-use service block that executes a reviewed `email_agent` package. The agent authors workflow JSON and compiled HTML/text; this module verifies events, schedules steps and delivers through the existing Email Delivery module. There are no AI calls at send time and no recurring plugin billing gate. Provider usage, hosting and maintenance remain client operating costs.

| Setting | Default | Purpose |
| --- | --- | --- |
| `enabled` | `false` | Enables the service; editor-published packages also require explicit dashboard activation. |
| `package_path` | `""` | Legacy source / initial editor seed: private directory containing `workflows/`, `content/` and `templates/`. Not needed for dashboard bundle import. The public WordPress tree is rejected. |
| `inactivity_delay_seconds` | `3600` | Legacy abandonment threshold, 1–2592000 seconds; editor-published inactivity overrides it. Workflow waits run afterward. |
| `postal_address` | `""` | Legacy sender address; editor-published postal address overrides it. |
| `timezone` | `""` | Store timezone for quiet hours, dates and daily scans; empty uses the site timezone. |
| `global_cap_count` / `global_cap_days` | `0` / `7` | Global marketing cap per customer for workflows with `frequency.respect_global_cap: true`; 0 disables. Over-cap sends are deferred. |
| `quiet_hours_start` / `quiet_hours_end` | `""` | `HH:MM` window (store timezone) in which commercial sends are deferred to the window end. |

Clients enter these settings, the Resend credentials and the sender identity in **Agency Agents → Setup** ([client setup](../../docs/client-setup.md)). Values saved there win over constants `AGENCY_EMAIL_AUTOMATION_<KEY>` and composition/environment values, which act only as agency defaults.

Read [the runtime profile](../../docs/email-runtime-profile.md) before generating the package. The module reads canonical agent output, not vendor-transpiled handoff templates. Every workflow must have `status: validated`; that field does not replace the agent's release approval process. Invalid or unsupported packages fail closed as a whole and log a rejection through `agency_log`.

## Client build procedure

1. Scaffold a separate client repository. Generate the client's sequences/templates using the runtime profile and complete the agent's profile, plan and release review gates.
2. Import its exported bundle JSON through **Tools → Email Marketing**, or deploy its canonical output directory outside the public web tree, with read permissions restricted to the application/operator. Run `php modules/email-automation/bin/validate-email-workflow-package.php /private/path/to/package` before activating. Add `--out /private/path/bundle.json` to export the package as one bundle for **Import package** (written with mode 0600; an existing file is kept unless you add `--force`).
3. Select the module in that client's composition: `bun run agency enable email-automation --config config/clients/<client>.json`. Set its settings in that client's config. In a scaffolded client, edit its own `agency.config.json` instead. Run `bun run agency sync`; the generated loader owns activation.
4. Configure the existing Email Delivery module with the client's SMTP/sending provider and verified sender domain. Configure a real server cron for Action Scheduler/WP-Cron. WP-Cron alone runs only when site traffic wakes it.
5. Open **Tools → Email Marketing** to edit content, template design, sender details and sequences. The editor has four tasks: Templates (a template library that opens a per-template workbench, with editable content blocks and link destinations for imported HTML), Sequences, Sender settings and Publish & history. Save, preview and publish; then explicitly activate the published version. Follow [the editor guide](../../docs/email-editor.md) for storage, review and rollback.
6. Test login, both classic and Block checkout, guest exclusion, consent withdrawal, purchase cancellation, signed unsubscribe confirmation and real mailbox delivery before launch. Confirm there are no overlapping WooCommerce transactional emails.

For deployments still using the legacy file source, replacing package files changes the package fingerprint and invalidates old queued work. Deploy the complete directory atomically while sending is disabled; a mixed directory is not a valid release. An in-flight provider request can finish during deactivation. Already used once-per-subject campaign keys are retained across reimports, so a new package does not replay old welcome emails.

## Events and authentication

| Workflow event | Built-in source |
| --- | --- |
| `customer.login` | WordPress's verified `wp_login` callback; one sequence per customer/workflow |
| `cart.abandoned` | Signed-in WooCommerce cart activity, then the configured inactivity delay without newer activity |
| `checkout.abandoned` | Signed-in checkout page entry, then the configured inactivity delay without newer activity |
| `order.placed` | Classic and Store API checkout order processing, with current user/order ownership checked |
| `customer.subscribed` | A signed-in customer explicitly opts in through WooCommerce account settings |
| `customer.created` | `user_register` and `woocommerce_created_customer` (one enrollment per signup) |
| `fulfillment.shipped` | `woocommerce_order_status_completed` |
| `customer.inactive`, `customer.unengaged`, `customer.birthday` | Daily derivation job (`agency_email_automation_daily_v2`) |
| `inventory.back_in_stock` | `POST /wp-json/agency-email/v1/notify-me` subscription (signed-in), or the signed `agency-marketing/v1/notify-me` bridge (headless), fired when the product returns to stock |
| `product.viewed` | `POST /wp-json/agency-email/v1/product-view` beacon for signed-in customers, or the signed `agency-marketing/v1/product-view` bridge (headless), then the inactivity delay |
| Any storefront event | Signed `POST /wp-json/agency-marketing/v1/events` from a headless storefront server (see below) |

See [runtime profile v2](../../docs/email-runtime-profile.md) for the full contract. Guest carts and arbitrary customer IDs never start a sequence. Guest **orders** enroll by billing email: transactional workflows always, commercial ones only after the checkout opt-in. `order.placed` means order submission, not successful payment. Payment completion can cancel reminders without enrolling a new recipient. Recovery jobs stop after new activity, an empty cart or a later order. Headless front ends use the signed storefront bridge in marketing-data instead of cookie-authenticated routes. A queue job retains the identity verified at event time; the customer need not remain logged in for every delayed send.

Trusted server extensions can call `do_action('agency_email_automation_event', $event, $userId, $subject, $values)`. The module verifies that `$userId` is the current signed-in user. Use authoritative event data and a stable subject ID. Never forward browser-provided customer identity or order data without ownership checks. This hook keeps working, and marketing-data now forwards it to every email tier.

### Headless storefronts (signed bridge)

Headless parity is now in place, matching the Shopify engine. A headless storefront's **server** signs requests to `POST /wp-json/agency-marketing/v1/events`, `/notify-me` and `/product-view` with the bridge secret: header `X-Agency-Email-Signature` = hex HMAC-SHA256 of the raw body, `timestamp` (ms) in the body, at most 5 minutes old, replays refused. Generate the secret in **Agency Agents → Setup → Email**. Those routes live in marketing-data and fire `agency_marketing_verified_email_event`. This module enrolls the `signed-rest` events from it (product views go through the same browse-abandonment delay). It ignores native-source events there because it already captures them directly. Full details and payloads: [docs/email-automation.md](../../docs/email-automation.md).

### Suppression

Owners can suppress a customer (account or guest email) in Tools → Marketing History or on the user's profile. Suppression fires `agency_email_customer_suppressed`. This module then cancels that customer's pending Action Scheduler / WP-Cron steps, and the send-time check also blocks suppressed recipients.

## Consent, templates and reliability

Commercial sends require current `agency_email_marketing_consent=yes` user meta. The account-settings checkbox provides explicit opt-in, records its update time and emits subscription only on an opt-in transition. Authentication and account creation do not imply consent. `agency_email_suppressed=yes` blocks all sends; the sending provider must also maintain bounce/complaint suppressions.

The module supplies customer/store variables, the configured postal address, and signed preference/unsubscribe URLs. Visiting a link displays a confirmation form; only a token-authorized POST opts out. A link is bound to the current customer email and site auth salt. Account settings are required to opt in again. Optional `agency_email_automation_variables` filters receive values, user ID, subject and email ID; supply additional verified scalar event values there. Missing values fail closed. HTML values are escaped.

Jobs use WooCommerce Action Scheduler where available, otherwise WP-Cron. A persistent step record prevents duplicate sends. Rejected SMTP calls and provider 429/5xx responses retry three times total (Retry-After honoured, else 1- and 2-minute backoff), then the step is held. If sending throws during submission, the step is held for operator review to avoid duplicates; a step stuck before submission past a 10-minute lease is reclaimed by the maintenance job. A recorded send can advance after a scheduling failure without resending. Work more than six hours late is recorded as expired and can be re-queued from Tools → Email Marketing. Republishing keeps running enrollments on their pinned revision. Inspect `agency_email_step_*` options and `agency_log` when recovering jobs; check the provider first. Provider acceptance does not prove inbox delivery. Keep dedupe records for the campaign lifetime and include this feature's account metadata, options, scheduled jobs and provider logs in client-specific privacy/export/deletion and retention procedures.

Local tests: `php modules/email-automation/tests/email-runtime-v2-regression-tests.php` (includes the editor and runtime checks), `php modules/email-automation/tests/email-package-export-cli-tests.php` (bundle export), `php modules/email-automation/tests/email-runtime-contract-vector-tests.php` (shared contract vectors and agent fixtures), `bun run agency lint email-automation`, `bun run blocks:validate`, and PHP syntax lint. The runtime test uses boundary doubles; it does not certify live WooCommerce checkout or SMTP delivery.

## Local verification record — 2026-11-21

Fourteen checks passed against the real module with WordPress boundary doubles: package loading, graph/guard rejection, escaping/missing data, duplicate execution, withdrawn consent, guest exclusion, inactivity timing, purchase/new-activity cancellation, package replacement and bounded waits, and configurable inactivity. Module lint, all-module lint, registry validation and generated composition sync passed in staging; PHP syntax was checked with available PHP 8.2.29 (deployment target remains PHP 8.3+). The representative Shopify canonical checkout fixture was accepted by this importer. These checks send no mail and do not certify a live WooCommerce/SMTP deployment.

## Marketing history integration

This module now requires `marketing-data`. See [the history guide](../../docs/marketing-history.md) for reports, provider callbacks, explicit staff access and account linking. WhatsApp adds a separate consented, reviewed, provider-approved template campaign composer. Existing sending activation remains explicit.

## Source navigation

The stable `email-automation.php` entry loads the named WordPress implementation in `src/`. Edit source here, then regenerate the client module loader.

| Source | Responsibility |
| --- | --- |
| [email-automation-wordpress-plugin.php](src/email-automation-wordpress-plugin.php) | Register authenticated WordPress/WooCommerce event sources, consent settings and scheduled email delivery. |
| [email-editor-workspace-repository.php](src/email-editor-workspace-repository.php) | Save versioned client email drafts, imports, published revisions and restores without overwriting concurrent edits. |
| [email-template-and-sequence-dashboard.php](src/email-template-and-sequence-dashboard.php) | Register the WordPress email editor screen and authorize draft editing, preview, publishing and activation. |
| [email-template-and-sequence-draft-compiler.php](src/email-template-and-sequence-draft-compiler.php) | Validate editable email templates/design and compile deterministic sequence definitions for delivery. |
| [email-workflow-package-validation.php](src/email-workflow-package-validation.php) | Validate the supported static email package and safely render customer template values. |
| [email-runtime-template-renderer.php](src/email-runtime-template-renderer.php) | Render the email/2 template language and tag store links (port of the agent's reference renderer). |
| [email-runtime-settings-and-send-policy.php](src/email-runtime-settings-and-send-policy.php) | `get_email_runtime_settings()` boundary, quiet hours, global cap and retry delays. |
| [email-woocommerce-event-adapters.php](src/email-woocommerce-event-adapters.php) | Build cart, order, fulfillment, inventory and product values (with line items) from WooCommerce. |
| [email-sequence-job-queue.php](src/email-sequence-job-queue.php) | Schedule jobs, record and re-queue expired jobs, submit to the HTTP provider with retry classification. |

Browser editor files live in `assets/`; regression checks live in `tests/`; package validation/export tools live in `bin/` where present. Use `bun run code:find email` from the root. Read [the naming guide](../../docs/code-organization-and-naming.md).
