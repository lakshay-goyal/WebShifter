# WhatsApp Support Automation

One-time chatbot module (`tier: one-time`) on [`whatsapp-engine`](../whatsapp-engine/README.md). It adds the shared visual chatbot editor, runtime bundle import/export, draft/published workflow versions, deterministic button/list routing, idle expiry and the optional order-status lookup. The engine keeps the Meta connection, signed webhook, durable queues, opt-out and inbox. It conflicts with `whatsapp-agent-premium`. No runtime AI or agency messaging gateway is needed.

Read [setup and activation](../../docs/whatsapp-automation.md), [runtime bundle contract](../../docs/whatsapp-runtime-profile.md) and [connection research](../../docs/whatsapp-connection-research.md).

| Setting | Default | Purpose |
| --- | --- | --- |
| — | — | `worker_batch_size` moved to `whatsapp-engine` (old saved values still apply). |

Credentials, retention and the chatbot runtime settings (timezone and business hours, idle timeout, STOP confirmation, START keywords, store name, order lookup on/off) are client-managed in Tools → WhatsApp Support and consumed by the runtime (profile `whatsapp/2`). Token/app secret are encrypted; the verify token must be shown for Meta callback setup. Dashboard access requires administrator or explicitly delegated marketing access plus nonce checks; provider connection changes remain administrator-only. Public webhook permissions validate raw-body Meta signatures and account/phone scope.

Agency Agents → Setup links to this page for WhatsApp and shows connection status (including Reconnect required); credentials stay DB-first and are encrypted with the Agency Agents secret box when that module is loaded, with legacy salt-derived values still readable. See [client setup](../../docs/client-setup.md).

This is an agency loader module, not a standalone distributable plugin: it requires the declared core runtime helpers. Works without WooCommerce. With WooCommerce, the optional order_status lookup verifies order number plus phone/email (`src/woocommerce-order-status-lookup.php`); other private operations remain unavailable-to-human boundaries. Replies are processed inline after the webhook; WP-Cron is the fallback. Ordinary freeform replies require the active customer-service window. The separate campaign composer accepts current Meta-approved text templates with explicit consent and review, including eligible template sends outside that window.

Checks: module/all-module lint and blocks validation; PHP syntax; tests/whatsapp-workflow-engine-regression-tests.php; tests/whatsapp-conversation-vector-tests.php; tests/whatsapp-runtime-settings-and-adapter-tests.php; tests/whatsapp-shopify-parity-scenario-tests.php (Shopify parity: interactive reply history, fail-closed imports, fixture drafts with order lookup, runtime-profile limits and the contract copy check); isolated integration/browser evidence in docs/whatsapp-verification.md.

## Visual editor

The editor in Tools → WhatsApp Support is plain browser JavaScript in `assets/` (no build step). `whatsapp-workflow-map-layout.mjs` lays out the conversation map in columns from the first step. It keeps every route, including retries and fallbacks. Returns and retries are drawn as dashed arrows.

- Zoom with the − / + buttons, **Fit map** or **100%**. Drag the empty canvas to pan.
- **Focus selected step** dims routes that do not touch the selected step. **Show all paths** shows every route with its label.
- **Step list** shows the same steps as a keyboard-friendly list. **Map view** switches back.
- **Business information & global replies** holds the first step, global routes, menu/human/stop commands and company facts.
- **Test conversation** opens a local preview. No WhatsApp messages are sent.
- Leaving the page with unsaved edits shows the browser's warning. A successful **Save draft** clears it. Save still posts the draft with its etag, as before.

Checks: `node --test modules/whatsapp-automation/tests/*.test.mjs` (map layout and unsaved-changes tracking).

## Marketing history integration

This module now requires `marketing-data`. See [the history guide](../../docs/marketing-history.md) for reports, provider callbacks, explicit staff access and account linking. WhatsApp adds a separate consented, reviewed, provider-approved template campaign composer. Existing sending activation remains explicit.

## Source navigation

The stable `whatsapp-automation.php` entry loads the named WordPress implementation in `src/`. Edit source here, then regenerate the client module loader.

| Source | Responsibility |
| --- | --- |
| [whatsapp-automation-wordpress-plugin.php](src/whatsapp-automation-wordpress-plugin.php) | Load the engine and register the chatbot responder and flow-builder dashboard extension. |
| [whatsapp-chatbot-workflow-engine.php](src/whatsapp-chatbot-workflow-engine.php) | Validate chatbot graphs and deterministically resolve prompts, choices and state transitions (shared primitives live in the engine). |
| [whatsapp-chatbot-conversation-responder.php](src/whatsapp-chatbot-conversation-responder.php) | Engine responder: advance conversations through the published flow, run order lookups, expire idle chats. |
| [whatsapp-chatbot-flow-builder-dashboard.php](src/whatsapp-chatbot-flow-builder-dashboard.php) | Flow builder card on Tools → WhatsApp Support: editor assets, bundle import, draft save and publish. |
| [woocommerce-order-status-lookup.php](src/woocommerce-order-status-lookup.php) | Verify an order by number plus phone/email and return order status variables for the order_status lookup. |

Browser editor files live in `assets/`; regression checks live in `tests/`; package validation/export tools live in `bin/` where present. Use `bun run code:find whatsapp` from the root. Read [the naming guide](../../docs/code-organization-and-naming.md).
