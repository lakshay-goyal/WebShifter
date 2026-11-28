# WhatsApp Support Automation

Optional service module for a client-owned WhatsApp Cloud API account. It includes a shared visual chatbot editor, draft/published workflow versions, deterministic button/list routing, signed webhook capture, durable queues and an administrator conversation inbox. No runtime AI or agency messaging gateway is needed.

Read [setup and activation](../../docs/whatsapp-automation.md), [runtime bundle contract](../../docs/whatsapp-runtime-profile.md) and [connection research](../../docs/whatsapp-connection-research.md).

| Setting | Default | Purpose |
| --- | --- | --- |
| worker_batch_size | 20 | Maximum outgoing replies considered per worker invocation, 1–50. |

Credentials, retention and the chatbot runtime settings (timezone and business hours, idle timeout, STOP confirmation, START keywords, store name, order lookup on/off) are client-managed in Tools → WhatsApp Support and consumed by the runtime (profile `whatsapp/2`). Token/app secret are encrypted; the verify token must be shown for Meta callback setup. Dashboard access requires administrator or explicitly delegated marketing access plus nonce checks; provider connection changes remain administrator-only. Public webhook permissions validate raw-body Meta signatures and account/phone scope.

Agency Agents → Setup links to this page for WhatsApp and shows connection status (including Reconnect required); credentials stay DB-first and are encrypted with the Agency Agents secret box when that module is loaded, with legacy salt-derived values still readable. See [client setup](../../docs/client-setup.md).

This is an agency loader module, not a standalone distributable plugin: it requires the declared core runtime helpers. Works without WooCommerce. With WooCommerce, the optional order_status lookup verifies order number plus phone/email (`src/woocommerce-order-status-lookup.php`); other private operations remain unavailable-to-human boundaries. Replies are processed inline after the webhook; WP-Cron is the fallback. Ordinary freeform replies require the active customer-service window. The separate campaign composer accepts current Meta-approved text templates with explicit consent and review, including eligible template sends outside that window.

Checks: module/all-module lint and blocks validation; PHP syntax; tests/whatsapp-workflow-engine-regression-tests.php; tests/whatsapp-conversation-vector-tests.php; tests/whatsapp-runtime-settings-and-adapter-tests.php; isolated integration/browser evidence in docs/whatsapp-verification.md.

## Marketing history integration

This module now requires `marketing-data`. See [the history guide](../../docs/marketing-history.md) for reports, provider callbacks, explicit staff access and account linking. WhatsApp adds a separate consented, reviewed, provider-approved template campaign composer. Existing sending activation remains explicit.

## Source navigation

The stable `whatsapp-automation.php` entry loads the named WordPress implementation in `src/`. Edit source here, then regenerate the client module loader.

| Source | Responsibility |
| --- | --- |
| [approved-whatsapp-template-campaigns.php](src/approved-whatsapp-template-campaigns.php) | Validate current Meta-approved text templates, record explicit consent and prepare reviewed campaigns. |
| [whatsapp-automation-wordpress-plugin.php](src/whatsapp-automation-wordpress-plugin.php) | Register Meta verification/webhook routes, initialize WhatsApp storage and schedule queue/retention workers. |
| [whatsapp-chatbot-workflow-engine.php](src/whatsapp-chatbot-workflow-engine.php) | Validate chatbot graphs and deterministically resolve prompts, choices, state transitions and Meta event payloads. |
| [whatsapp-cloud-api-client.php](src/whatsapp-cloud-api-client.php) | Encrypt provider credentials, verify signatures and call the client-owned WhatsApp Cloud API. |
| [whatsapp-conversation-record-repository.php](src/whatsapp-conversation-record-repository.php) | Persist WhatsApp conversations, queued messages, workflow revisions and interaction records transactionally. |
| [whatsapp-workflow-and-inbox-dashboard.php](src/whatsapp-workflow-and-inbox-dashboard.php) | Register and render the WordPress chatbot editor, connection setup, conversation inbox and campaign composer. |
| [woocommerce-order-status-lookup.php](src/woocommerce-order-status-lookup.php) | Verify an order by number plus phone/email and return order status variables for the order_status lookup. |
| [whatsapp-workflow-and-message-orchestrator.php](src/whatsapp-workflow-and-message-orchestrator.php) | Coordinate chatbot revisions, support interactions, incoming queues, approved campaigns and message dispatch. |

Browser editor files live in `assets/`; regression checks live in `tests/`; package validation/export tools live in `bin/` where present. Use `bun run code:find whatsapp` from the root. Read [the naming guide](../../docs/code-organization-and-naming.md).
