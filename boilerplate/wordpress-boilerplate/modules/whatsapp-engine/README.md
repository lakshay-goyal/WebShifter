# WhatsApp Engine

Tier-neutral WhatsApp Cloud API engine (`tier: engine`). Both agent tiers require it: one-time clients add `whatsapp-automation` (chatbot flow builder), premium clients add `whatsapp-agent-premium`. It never contains the chatbot editor or flow runtime.

It owns the client-owned Meta connection and **Tools → WhatsApp Support** (slug `agency-whatsapp`, form action `agency_whatsapp`), the verified webhook `/wp-json/agency-whatsapp/v1/webhook`, the `wp_agency_whatsapp` record table, the inbox with human replies, STOP/START opt-out, approved-template campaigns, the `agency_whatsapp_worker`/`agency_whatsapp_retention` cron workers and retention/erasure. Option and record names are unchanged from the former `whatsapp-automation` module, so existing sites keep their connection and history.

| Setting | Default | Purpose |
| --- | --- | --- |
| worker_batch_size | 20 | Queued replies per worker run, 1–50. A value saved under `whatsapp-automation` before the split still applies until one is saved here. |

Without a chatbot (premium and engine-only sites) every customer message waits for a person, sending can be activated once credentials, subscription and webhook are verified, and STOP/UNSUBSCRIBE suppress a conversation until one of the runtime START words arrives (an optional STOP confirmation is sent once). If a customer is erased while a send is still in flight, the worker does not write the message back.

## Extension points

| Seam | Used by |
| --- | --- |
| `WhatsAppConversationOrchestrator::useDefaultConversationResponder()` with `WhatsAppConversationResponder` | `whatsapp-automation` answers conversations through published flows. |
| `WhatsAppSupportDashboardController::registerDashboardExtension()` with `WhatsAppDashboardExtension` | `whatsapp-automation` adds the flow builder card and the save/publish intents. |
| filter `agency_whatsapp_marketing_outreach_owner` | `whatsapp-agent-premium` takes over marketing outreach while enabled. |

## Source navigation

| Source | Responsibility |
| --- | --- |
| [whatsapp-engine-wordpress-plugin.php](src/whatsapp-engine-wordpress-plugin.php) | Meta verification/webhook routes, storage setup and queue/retention workers. |
| [whatsapp-conversation-and-message-orchestrator.php](src/whatsapp-conversation-and-message-orchestrator.php) | Incoming events, inbox actions, opt-out, campaigns, dispatch, erasure; flow revisions through a responder. |
| [whatsapp-connection-and-inbox-dashboard.php](src/whatsapp-connection-and-inbox-dashboard.php) | Connection setup, runtime/opt-out settings, inbox and campaign composer. |
| [whatsapp-messaging-primitives.php](src/whatsapp-messaging-primitives.php) | Clock, runtime settings, Meta webhook parsing, delivery status, redaction, service window, payloads, opt-out keywords. |
| [whatsapp-conversation-record-repository.php](src/whatsapp-conversation-record-repository.php) | Transactional conversation, queue and audit records. |
| [whatsapp-cloud-api-client.php](src/whatsapp-cloud-api-client.php) | Credential encryption, signature checks and Cloud API calls. |
| [approved-whatsapp-template-campaigns.php](src/approved-whatsapp-template-campaigns.php) | Meta-approved template validation, consent and reviewed campaigns. |
| [whatsapp-store-data-erasure.php](src/whatsapp-store-data-erasure.php) | "Erase all WhatsApp data": drops `wp_agency_whatsapp`, deletes `agency_whatsapp_*` options and stops the WhatsApp jobs. |

## Erase all WhatsApp data

Mu-plugin modules have no uninstall step, so the store-wide erase (Shopify's `eraseShopWhatsAppData`) is a button. Administrators find it at the bottom of WhatsApp Support, under **Erase all WhatsApp data**. To confirm, type `ERASE WHATSAPP DATA`. It removes every conversation, message, consent record, workflow and saved credential. It also stops the WhatsApp jobs. The table comes back empty on the next request, so you can connect again. Email and marketing history stay. It uses the same scope as the WhatsApp part of the agency-agents uninstall cleanup. The action `agency_whatsapp_data_erased` fires afterwards.

Tests: `php modules/whatsapp-engine/tests/whatsapp-engine-without-chatbot-tests.php` (no chatbot loaded), `whatsapp-engine-shopify-parity-scenario-tests.php` and `whatsapp-erase-all-data-tests.php` (erase scope). Setup guide: [docs/whatsapp-connection-research.md](../../docs/whatsapp-connection-research.md).
