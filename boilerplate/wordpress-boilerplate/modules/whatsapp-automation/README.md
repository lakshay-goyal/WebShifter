# WhatsApp Support Automation

Optional service module for a client-owned WhatsApp Cloud API account. It includes a shared visual chatbot editor, draft/published workflow versions, deterministic button/list routing, signed webhook capture, durable queues and an administrator conversation inbox. No runtime AI or agency messaging gateway is needed.

Read [setup and activation](../../docs/whatsapp-automation.md), [runtime bundle contract](../../docs/whatsapp-runtime-profile.md) and [connection research](../../docs/whatsapp-connection-research.md).

| Setting | Default | Purpose |
| --- | --- | --- |
| worker_batch_size | 20 | Maximum outgoing replies considered per worker invocation, 1–50. |

Credentials and retention are client-managed in Tools → WhatsApp Support and consumed by the runtime. Token/app secret are encrypted; the verify token must be shown for Meta callback setup. Access requires manage_options plus nonce checks. Public webhook permissions validate raw-body Meta signatures and account/phone scope.

This is an agency loader module, not a standalone distributable plugin: it requires the declared core runtime helpers. Works without WooCommerce; private order/account operations remain unavailable-to-human boundaries. Templates are draft-only and no messages are sent outside the active customer-service window.

Checks: module/all-module lint and blocks validation; PHP syntax; tests/engine.php; isolated integration/browser evidence in docs/whatsapp-verification.md.

## Marketing history integration

This module now requires `marketing-data`. See [the history guide](../../docs/marketing-history.md) for reports, provider callbacks, explicit staff access and account linking. WhatsApp adds a separate consented, reviewed, provider-approved template campaign composer. Existing sending activation remains explicit.
