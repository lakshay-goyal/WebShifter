# Whatsapp support

Start with [WhatsAppSupportDashboardPage.tsx](WhatsAppSupportDashboardPage.tsx). Framework route exports remain in `app/routes/`.

Webhook route → createVerifiedWhatsAppWebhookRouteHandlers → recordIncomingWhatsAppWebhookEvents → (inline, worker fallback) processPendingWhatsAppMessages → advanceWhatsAppChatbotConversation (+ lookupShopifyOrderStatusForWhatsApp for order_status) → sendWhatsAppCloudApiMessage. Runtime profile whatsapp/2: `contracts/agency/whatsapp/`.

| Source | Responsibility |
| --- | --- |
| [whatsapp-support-dashboard-request-handlers.server.ts](whatsapp-support-dashboard-request-handlers.server.ts) | Authorize WhatsApp connection setup, workflow drafts, inbox actions, consent and campaign review/queue operations. |
| [WhatsAppSupportDashboardPage.tsx](WhatsAppSupportDashboardPage.tsx) | Connect the client WhatsApp workflow editor, inbox, connection setup and reviewed campaign forms. |
| [approved-whatsapp-template-campaigns.server.ts](approved-whatsapp-template-campaigns.server.ts) | Validate current Meta-approved text templates, record explicit consent and prepare reviewed campaigns. |
| [whatsapp-app-uninstall-and-data-erasure.server.ts](whatsapp-app-uninstall-and-data-erasure.server.ts) | Disable WhatsApp after app uninstall and erase shop-scoped WhatsApp records after redaction. |
| [whatsapp-chatbot-visual-workflow-editor.mjs](whatsapp-chatbot-visual-workflow-editor.mjs) | Render the editable chatbot map, message/choice controls and local conversation preview. |
| [whatsapp-chatbot-workflow-engine.mjs](whatsapp-chatbot-workflow-engine.mjs) | Validate chatbot graphs and deterministically resolve prompts, choices, state transitions and Meta event payloads. |
| [whatsapp-cloud-api-client.server.ts](whatsapp-cloud-api-client.server.ts) | Encrypt provider credentials, verify signatures and call the client-owned WhatsApp Cloud API. |
| [whatsapp-conversation-record-repository.server.ts](whatsapp-conversation-record-repository.server.ts) | Persist WhatsApp conversations, queued messages, workflow revisions and interaction records transactionally. |
| [whatsapp-webhook-request-handlers.server.ts](whatsapp-webhook-request-handlers.server.ts) | Verify tenant-scoped Meta challenge/signature requests before queueing webhook events. |
| [whatsapp-order-status-lookup.server.ts](whatsapp-order-status-lookup.server.ts) | Verify an order by number plus the phone or email on it through the Admin API for the order_status lookup. |
| [whatsapp-runtime-settings-form.ts](whatsapp-runtime-settings-form.ts) | Parse and format the owner's business hours, timeout, STOP/START and order-lookup settings form. |
| [whatsapp-workflow-and-message-orchestration.server.ts](whatsapp-workflow-and-message-orchestration.server.ts) | Coordinate published chatbot revisions, verified inbound events, durable outbound messages, support actions and erasure. |

Run `bun test tests/email-automation tests/whatsapp-automation` from the repository root (`tests/whatsapp-automation/runtime-v2.test.ts` runs the shared conversation vectors); run admin typecheck/build after changing imports or server boundaries. See [activation and data semantics](../../../../../docs/marketing-history.md).
