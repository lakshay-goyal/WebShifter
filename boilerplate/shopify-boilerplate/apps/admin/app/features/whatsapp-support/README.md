# Whatsapp support (one-time chatbot)

Start with [WhatsAppSupportDashboardPage.tsx](WhatsAppSupportDashboardPage.tsx) (`/app/whatsapp`: flow builder, chatbot settings, activate/pause). Framework route exports remain in `app/routes/`. Connection, inbox, campaigns, webhooks and the worker are tier-neutral and live in [whatsapp-engine](../whatsapp-engine/README.md) (`/app/whatsapp-inbox`); deleting this folder leaves them working without a chatbot.

The engine's processPendingWhatsAppMessages calls the chatbot through the `whatsAppConversationAutomation` hook ([one-time-plugin-integration.server.ts](one-time-plugin-integration.server.ts)) → advanceWhatsAppChatbotConversation (+ lookupShopifyOrderStatusForWhatsApp for order_status). Runtime profile whatsapp/2: `contracts/agency/whatsapp/`.

| Source | Responsibility |
| --- | --- |
| [WhatsAppSupportDashboardPage.tsx](WhatsAppSupportDashboardPage.tsx) | Host the visual workflow editor, draft/publish, chatbot runtime settings and activate/pause. |
| [whatsapp-support-dashboard-request-handlers.server.ts](whatsapp-support-dashboard-request-handlers.server.ts) | Authorize workflow drafts, publishing, runtime settings and chatbot activation. |
| [whatsapp-workflow-and-message-orchestration.server.ts](whatsapp-workflow-and-message-orchestration.server.ts) | Draft/publish, the chatbot `WhatsAppConversationAutomation` (advance, lookups, idle sweep) and chatbot-bound wrappers; re-exports the engine orchestration. |
| [one-time-plugin-integration.server.ts](one-time-plugin-integration.server.ts) | Contribute the chatbot automation to the engine through the optional plugin hook. |
| [whatsapp-chatbot-visual-workflow-editor.mjs](whatsapp-chatbot-visual-workflow-editor.mjs) | Render the editable chatbot map, message/choice controls and local conversation preview. |
| [whatsapp-chatbot-workflow-engine.mjs](whatsapp-chatbot-workflow-engine.mjs) | Validate chatbot graphs and deterministically resolve prompts, choices and state transitions (re-exports the engine's cloud-messaging helpers). |
| [whatsapp-workflow-map-layout.mjs](whatsapp-workflow-map-layout.mjs) | Lay out the workflow map for the visual editor. |
| [whatsapp-order-status-lookup.server.ts](whatsapp-order-status-lookup.server.ts) | Verify an order by number plus the phone or email on it through the Admin API for the order_status lookup. |
| [whatsapp-runtime-settings-form.ts](whatsapp-runtime-settings-form.ts) | Parse and format the owner's business hours, timeout, STOP/START and order-lookup settings form. |

Run `bun test tests/whatsapp-automation tests/whatsapp-engine` from the repository root (`tests/whatsapp-automation/runtime-v2.test.ts` runs the shared conversation vectors); run admin typecheck/build after changing imports or server boundaries. See [activation and data semantics](../../../../../docs/marketing-history.md).
