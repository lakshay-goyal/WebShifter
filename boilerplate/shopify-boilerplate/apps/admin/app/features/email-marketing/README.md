# Email marketing

Start with [EmailTemplateAndSequenceEditorPage.tsx](EmailTemplateAndSequenceEditorPage.tsx). Framework route exports remain in `app/routes/`.

Editor page → EmailMarketingWorkspaceRepository → draft compiler → published package → enrollCustomerInMatchingEmailSequences → processPendingEmailSequenceDeliveries → EmailMessageHistoryLedger

| Source | Responsibility |
| --- | --- |
| [email-editor-draft-request-handlers.server.ts](email-editor-draft-request-handlers.server.ts) | Authorize email draft read/save, preview, agent import, publication and revision restore. |
| [email-automation-settings-request-handlers.server.ts](email-automation-settings-request-handlers.server.ts) | Authorize email sending settings and update the installed/published workflow activation. |
| [EmailAutomationSettingsPage.tsx](EmailAutomationSettingsPage.tsx) | Load and submit the admin settings screen for installed email workflows and sending activation. |
| [EmailTemplateAndSequenceEditorPage.tsx](EmailTemplateAndSequenceEditorPage.tsx) | Connect the email editor screen to authorized draft save, preview, import, publish and restore actions. |
| [email-editor-workspace-repository.server.ts](email-editor-workspace-repository.server.ts) | Save versioned client email drafts, imports, published revisions and restores without overwriting concurrent edits. |
| [email-sender-and-delivery-settings.ts](email-sender-and-delivery-settings.ts) | Validate sender identity, postal address, reply-to settings and recovery inactivity limits. |
| [email-sequence-enrollment-and-delivery.server.ts](email-sequence-enrollment-and-delivery.server.ts) | Enroll verified customer events and process durable email delivery jobs with consent and retry checks. |
| [email-template-and-sequence-draft-model.ts](email-template-and-sequence-draft-model.ts) | Validate editor content/design and compile saved drafts into supported delivery workflows. |
| [email-template-and-sequence-visual-editor.mjs](email-template-and-sequence-visual-editor.mjs) | Render and edit email content, design, sender settings and sequences in the client browser. |
| [email-workflow-package-validation.ts](email-workflow-package-validation.ts) | Validate the supported static email package (runtime profile email/2) and render customer template values. |
| [email-runtime-profile.ts](email-runtime-profile.ts) | Allow-lists of runtime profile email/2; tested against `contracts/agency/email/runtime-profile.v2.json`. |
| [email-runtime-template-renderer.ts](email-runtime-template-renderer.ts) | Render default/url/money/date and line-item loops; tag store links with UTM and amid; passes the shared render vectors. |
| [email-runtime-settings.server.ts](email-runtime-settings.server.ts) | `getEmailRuntimeSettings(shop)` read boundary plus quiet-hours and global-cap scheduling. |
| [email-commerce-event-adapters.server.ts](email-commerce-event-adapters.server.ts) | Map orders, customers and fulfillments webhooks to events; process each webhook once. |
| [email-product-interest.server.ts](email-product-interest.server.ts) | Back-in-stock subscriptions and fan-out, browse-abandonment view events. |
| [email-derived-trigger-scans.server.ts](email-derived-trigger-scans.server.ts) | Daily win-back, sunset and birthday derivation. |
| [email-storefront-signed-request.server.ts](email-storefront-signed-request.server.ts) | Verify HMAC-signed storefront server requests. |

Run each file in `tests/email-automation` with `bun test <file>` from the repository root (the combined run shares one module mock across files); run admin typecheck/build after changing imports or server boundaries. See [activation and data semantics](../../../../../docs/marketing-history.md).
