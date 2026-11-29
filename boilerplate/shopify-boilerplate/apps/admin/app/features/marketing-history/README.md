# Marketing history

Start with [MarketingHistoryDashboardPage.tsx](MarketingHistoryDashboardPage.tsx). Framework route exports remain in `app/routes/`.

Signed provider callback → verifyResendWebhookSignatureAndTimestamp → parseResendEmailEngagementEvent → EmailMessageHistoryLedger → loadCustomerMarketingHistoryReport → dashboard

| Source | Responsibility |
| --- | --- |
| [marketing-history-dashboard-request-handlers.server.ts](marketing-history-dashboard-request-handlers.server.ts) | Authorize customer history reports, streaming exports, account links, staff access, retention and erasure. |
| [MarketingHistoryDashboardPage.tsx](MarketingHistoryDashboardPage.tsx) | Display customer histories, queries and reports; handle authorized export, linking, staff, retention and erasure actions. |
| [customer-marketing-report-queries.server.ts](customer-marketing-report-queries.server.ts) | Apply customer/date/workflow filters and query retained email histories, incoming queries and WhatsApp selections. |
| [email-engagement-event-processing.ts](email-engagement-event-processing.ts) | Parse email engagement events, apply observed status changes and calculate open timing without inventing reading duration. |
| [email-message-and-engagement-types.ts](email-message-and-engagement-types.ts) | Define the recorded email snapshot and normalized provider event shapes. |
| [email-message-history-ledger.server.ts](email-message-history-ledger.server.ts) | Persist rendered email snapshots and idempotent engagement events, reconcile early callbacks and erase retained content. |
| [incoming-email-query-capture.server.ts](incoming-email-query-capture.server.ts) | Capture incoming email metadata and retrieve a bounded pending message body from Resend. |
| [marketing-dashboard-permissions.server.ts](marketing-dashboard-permissions.server.ts) | Check marketing staff grants, administrator-only operations and authorized dashboard access. |
| [marketing-history-maintenance-worker.server.ts](marketing-history-maintenance-worker.server.ts) | Run bounded email history retention, pending-event reconciliation, incoming-query retrieval and Shopify summary synchronization. Called by the native email worker (one-time) or `api.agents.worker?mode=marketing-history` (premium). |
| [marketing-history-record-repository.server.ts](marketing-history-record-repository.server.ts) | Read and write indexed marketing records with database transactions and tenant/site isolation. |
| [marketing-record-identifier-hashing.server.ts](marketing-record-identifier-hashing.server.ts) | Create content-free hashes for durable marketing record identifiers. |
| [resend-webhook-signature-verification.server.ts](resend-webhook-signature-verification.server.ts) | Verify raw Resend webhook signatures, timestamps and payload size before event processing. |
| [shopify-customer-summary-synchronization.server.ts](shopify-customer-summary-synchronization.server.ts) | Build aggregate customer engagement summaries, save them into Shopify and verify mutation readback. |
| [whatsapp-customer-account-linking.server.ts](whatsapp-customer-account-linking.server.ts) | Issue expiring signed-in customer codes and consume them to link an authenticated account to a WhatsApp contact. |

Run `bun test tests/email-automation tests/whatsapp-automation` from the repository root; run admin typecheck/build after changing imports or server boundaries. See [activation and data semantics](../../../../../docs/marketing-history.md).
