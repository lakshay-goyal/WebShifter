# Email automation verification (WordPress), 2026-12-05

This is the WordPress counterpart of `shopify-boilerplate/docs/email-automation-verification.md`. It records the local checks run on 2026-12-05 for the Shopify → WordPress email port. No store, provider or mailbox was contacted. No email was sent. All PHP tests are plain PHP with WordPress boundary doubles, run in `php:8.3-cli`:

```bash
docker run --rm -v "$PWD":/w -w /w php:8.3-cli php modules/<module>/tests/<file>.php
```

## What was ported

- **Email editor redesign.** A template library leads into a per-template workbench. Imported HTML gets editable content blocks and link destinations. There is an "Advanced HTML and plain text" section, and separate Templates, Sequences, Sender settings and Publish & history tasks. Wait times are shown in readable units. The browser warns before you leave with unsaved edits. The server endpoint and intents did not change.
- **Owner suppression.** `EmailCustomerSignals::suppress()` and `unsuppress()` work for accounts and guests. The Marketing History screen has `suppress` / `unsuppress` intents, and the user profile has a control. Both check capability and a nonce. `agency_email_customer_suppressed` cancels pending steps.
- **Tier-neutral verified events.** `agency_marketing_verified_email_event` is fired from native WooCommerce hooks, the signed bridge, the older custom hook and the one-time module's own back-in-stock events. Premium now receives order, back-in-stock, birthday, subscription and view events. Before, nothing fired its hook.
- **Signed storefront bridge.** `agency-marketing/v1/events`, `/notify-me` and `/product-view` work like Shopify: `X-Agency-Email-Signature` is a hex HMAC-SHA256 of the raw body, there is a 5-minute body timestamp, body caps of 64/4/8 KB, and replay protection. The secret is stored encrypted through Agency Agents Setup, which also has a "Generate bridge secret" action.
- **Package export.** `bin/validate-email-workflow-package.php --out <file> [--force]`.

## Results

| Check | Result |
| --- | --- |
| `email-automation/tests/email-editor-and-delivery-regression-tests.php` | Pass, 53 checks. Includes a round trip that edits an HTML content block and a link: the safe edit is saved and rendered, while `javascript:`, entity-obfuscated `javascript:`, `http:`, `<script>`, `<img onerror>` and an added `onclick` are rejected and the last safe draft is kept. |
| `email-automation/tests/email-sequence-runtime-regression-tests.php` | Pass, 20 checks. New: native-source verified events are not enrolled twice, a signed event enrolls, and suppression cancels only that customer's pending WP-Cron steps. |
| `email-automation/tests/email-runtime-v2-regression-tests.php` | Pass, 112 checks |
| `email-automation/tests/email-transactional-import-and-telemetry-tests.php` | Pass, 40 checks |
| `email-automation/tests/email-runtime-contract-vector-tests.php` | Pass, 96 vectors |
| `email-automation/tests/email-package-export-cli-tests.php` (new) | Pass, 10 checks: writes the bundle with mode 0600, refuses to overwrite without `--force`, writes nothing for an invalid package, leaves no temporary files |
| `marketing-data/tests/email-suppression-and-signed-bridge-tests.php` (new) | Pass, 43 checks: user and guest suppression, the fired action, pending-step cancellation, the profile control (nonce and capability), HMAC verification (401/404/413), the 300-second window, replay keys, the shop check and the event shape rules |
| `marketing-data/tests/customer-marketing-privacy-requests-tests.php` | Pass, 43 checks |
| `marketing-data/tests/email-customer-signals-tests.php` | Pass, 8 checks |
| `marketing-data/tests/email-engagement-and-account-linking-regression-tests.php` | Pass, 16 checks |
| `marketing-data/tests/marketing-report-timezone-and-json-count-tests.php` | Pass, 13 checks |
| `email-agent-premium/tests/premium-integration-regression-tests.php` | Pass, 100 checks |
| `email-agent-premium/tests/premium-only-verified-event-route-tests.php` (new, port of Shopify `event-route-without-native-plugin`) | Pass, 21 checks. A premium-only composition with no one-time module receives signed order and product-view events, native order, back-in-stock and birthday events. Replays and the native duplicate of the same order collapse to one record. Bad signature, oversized body, bridge off, stale, wrong shop, unknown customer and server-only events are all refused. |
| `agency-agents/tests/agents-setup-wizard-tests.php` | Pass, 61 checks (includes the new `generate-bridge-secret` intent in the intent table) |
| `php -l` on every changed PHP file | No syntax errors |
| `node --check` on both editor `.mjs` files | OK |
| `bun run agency lint marketing-data email-automation email-agent-premium agency-agents` | All four valid |
| `bun run check` | Pass (registry, components, parity, contracts, `tests/cli` 43 pass) |

## Not verified here

- The local Docker stack is running, but its composition does not select marketing-data, email-automation or email-agent-premium, so the new REST routes were not called over HTTP. The route behaviour above comes from the boundary-double tests.
- No browser or DOM run of the redesigned editor. The repository has no DOM test library.
- The Action Scheduler path of pending-step cancellation is written but only the WP-Cron path is exercised by a test.
- Real WooCommerce checkout, server cron, Resend delivery and a real headless storefront signer remain per-client acceptance evidence.
