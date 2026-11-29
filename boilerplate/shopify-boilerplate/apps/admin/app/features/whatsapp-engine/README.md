# WhatsApp engine

Tier-neutral WhatsApp runtime used by every client (one-time chatbot, premium and shared infrastructure). Nothing here imports `whatsapp-support` (one-time) or `*-premium`. Start with [WhatsAppConnectionAndInboxDashboardPage.tsx](WhatsAppConnectionAndInboxDashboardPage.tsx) (`/app/whatsapp-inbox`).

Webhook route `api.whatsapp.$shop` → createVerifiedWhatsAppWebhookRouteHandlers → recordIncomingWhatsAppWebhookEvents → (inline, worker fallback `api.whatsapp-worker`) processPendingWhatsAppMessages → optional `WhatsAppConversationAutomation` (hook `whatsAppConversationAutomation`, contributed by the one-time chatbot) → sendWhatsAppCloudApiMessage. Without an automation, inbound messages wait in the inbox (`waiting_for_human`); STOP (`DEFAULT_WHATSAPP_STOP_KEYWORDS`) suppresses and the runtime-settings START keywords re-enable.

| Source | Responsibility |
| --- | --- |
| [WhatsAppConnectionAndInboxDashboardPage.tsx](WhatsAppConnectionAndInboxDashboardPage.tsx) | Connection setup, inbox (take over, reply, resolve, erase, export), reviewed campaigns, sending switch, worker recovery. |
| [whatsapp-connection-and-inbox-dashboard-request-handlers.server.ts](whatsapp-connection-and-inbox-dashboard-request-handlers.server.ts) | Authorize and process those dashboard reads and writes. |
| [whatsapp-conversation-and-message-orchestration.server.ts](whatsapp-conversation-and-message-orchestration.server.ts) | Inbound records, STOP/START, outbound queue and worker drain, inbox actions, connection, erasure, recovery, campaign queue, audit. |
| [whatsapp-conversation-automation.ts](whatsapp-conversation-automation.ts) | The automation contract the orchestration calls for customer turns, idle sweeps, activation and resume. |
| [whatsapp-cloud-messaging.mjs](whatsapp-cloud-messaging.mjs) | Pure helpers: Meta webhook parsing, Cloud API payloads, delivery status, customer-service window, redaction, runtime settings. |
| [whatsapp-cloud-api-client.server.ts](whatsapp-cloud-api-client.server.ts) | Encrypt provider credentials, verify signatures and call the client-owned WhatsApp Cloud API. |
| [whatsapp-conversation-record-repository.server.ts](whatsapp-conversation-record-repository.server.ts) | Persist WhatsApp records transactionally and hold the exclusive worker lock. |
| [whatsapp-webhook-request-handlers.server.ts](whatsapp-webhook-request-handlers.server.ts) | Verify tenant-scoped Meta challenge/signature requests before queueing webhook events. |
| [approved-whatsapp-template-campaigns.server.ts](approved-whatsapp-template-campaigns.server.ts) | Validate Meta-approved text templates, record explicit consent and prepare reviewed campaigns. |
| [whatsapp-app-uninstall-and-data-erasure.server.ts](whatsapp-app-uninstall-and-data-erasure.server.ts) | Disable WhatsApp after app uninstall and erase shop-scoped records after redaction. |

Run `bun test tests/whatsapp-engine tests/whatsapp-automation` from the repository root.
