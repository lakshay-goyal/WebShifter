# WhatsApp Agent Premium

Optional store dashboard and read-only evidence feed for the separate Python Premium service.
Read [connection and activation](../../../../../docs/whatsapp-agent-premium.md) before enabling a real client. Credentials stay on the server; copying this code does not deploy the service, install cron, approve templates or send messages.

## Navigate the feature

| File                                                                                         | Responsibility                                                                                                                                     |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PremiumServiceResult.tsx](PremiumServiceResult.tsx)                                         | Display reports and returned evidence as escaped readable text.                                                                                    |
| [WhatsAppPremiumDashboardPage.tsx](WhatsAppPremiumDashboardPage.tsx)                         | Render connection status and labelled Premium service controls.                                                                                    |
| [premium-api-connection.server.ts](premium-api-connection.server.ts)                         | Construct a fixed tenant connection from server environment; call allowlisted API operations with role-specific credentials and bounded responses. |
| [premium-conversation-feed.server.ts](premium-conversation-feed.server.ts)                   | Authorize the independent feed token and configured installation before exporting evidence.                                                        |
| [premium-dashboard-request-handlers.server.ts](premium-dashboard-request-handlers.server.ts) | Verify Shopify sessions, owner permission, same-origin forms, opt-in enablement and local inbox coordination.                                      |
| [premium-evidence-page-builder.ts](premium-evidence-page-builder.ts)                         | Read narrow repository interfaces and produce paginated, redacted runtime records with verified account links.                                     |
| [premium-plugin-contracts.ts](premium-plugin-contracts.ts)                                   | Validate paths, form fields, tenant binding, cursor ranges and feed field allowlists.                                                              |

It reuses only the tier-neutral [WhatsApp engine](../whatsapp-engine/README.md) (conversation records, Cloud API client, consent, inbox actions); it never imports the one-time chatbot in `whatsapp-support`. The local inbox is `/app/whatsapp-inbox`.

The operation catalog is shared with the other boilerplate and the Python service. Add fields/operations in all three copies, then test the authenticated request and feed normalization. New business reasoning stays in Python behind its factories.
