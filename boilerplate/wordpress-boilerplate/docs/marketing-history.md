# Customer marketing history and reporting

The email and WhatsApp editors keep their existing saved draft/published workflow behavior. The marketing history feature adds durable outbound email snapshots, signed provider events, per-customer and per-campaign reports, WhatsApp selection/path reporting, exports, retention and explicit staff access. New captures start after this update; missing historical selections or opens cannot be reconstructed.

## What is recorded

Email messages retain recipient/customer, workflow/template/step/revision, subject, rendered HTML/plain text, provider ID, submission state, observed delivery/open/click/bounce/complaint events and timestamps. Duplicate provider callbacks do not inflate counts; early receipts reconcile after provider mapping and late delivery never downgrades an observed open. Bounces/complaints/suppressions block further marketing. Failed or uncertain submissions retain a separate state. The history export includes retained message snapshots and all retained events, without a 30/50-row truncation.

Reports count messages created in the selected UTC range; unique observed opens/clicks describe each message's retained lifetime. Opens and clicks can include privacy prefetching or automated scanners. First observed open time is measured from the recorded send time. “No observed open after X” does not establish that a person left the email unread. Reading duration remains null/unavailable: an interval between pixel requests is not time spent reading. Provider tracking can be enabled, disabled or unknown; enabling a provider setting remains a deployment step.

WhatsApp retains authoritative option ID/label, source/destination, prompt context, pinned revision, timestamps and accepted/invalid choice status before compacting the webhook. Reports aggregate choices and paths; conversation exports now include interactions and transitions. Unsupported media retains its type, provider media ID, filename/caption where supplied; media files are not downloaded. This is distinct from reading or analyzing an attachment's contents.

Incoming email queries are captured from signed Resend receiving events. The bounded worker retrieves body and attachment metadata from the Receiving API. Bodies above 1 MB per representation are explicitly marked truncated; attachments remain at the provider. A sender email is not authenticated customer identity. Staff can associate a query only after verifying the customer, and can retry held retrievals. Receiving requires a configured inbound domain. Unlinked incoming mail has its own inbox-level erasure control and retention; associate a verified customer before expecting it in account-based privacy exports.

## Customer identity and permissions

A signed-in customer can generate a single-use, ten-minute code and send `LINK <code>` to the configured WhatsApp support chatbot. The code proves control of both the authenticated account and the sending WhatsApp contact. Codes are stored as hashes, rate-limited when issued, masked in retained transcripts and never treated as marketing consent. Expired/reused/cross-tenant codes fail. Staff can also record a manually verified association or unlink it. Ordinary matching by phone number or email does not grant identity.

Only the owner/administrator can grant marketing staff access or change provider connection/recovery settings. Explicitly delegated staff can edit marketing workflows and inspect/manage their customer histories. General storefront settings retain their existing owner restrictions. Retention/deletion and vendor-level suppression cannot be used to silently opt a customer back in.

## WhatsApp approved-template campaigns

The WhatsApp dashboard includes a separate campaign composer. Record explicit WhatsApp marketing opt-in and its evidence for each existing conversation. Select an approved Meta MARKETING/UTILITY template name/language and bounded text body/header parameters, then review the rendered message and recipient conversation IDs. Confirming a review queues at most 100 contacts. Duplicate confirmation of the same review does not queue twice. Reviews expire after five minutes; pausing a campaign cancels remaining work at dispatch.

Template approval is fetched from the configured client's Meta account; a draft/status in an imported agent bundle cannot authorize sending. Media headers and dynamic URL buttons are rejected by this initial composer. Template editing/submission/approval in Meta remains an external provider workflow. Campaigns require an active verified connection, current recorded consent and a matching account at queue and dispatch. STOP, revoked consent, connection changes and global pause prevent sends. Approved templates can be sent outside the service window; ordinary freeform replies still require the service window. The same durable outbox and delivery/read history are used, with ambiguous sends held for review.

## Lifecycle

Email history defaults to 365 days; owner settings can select 1–3650 days. WhatsApp keeps its separate configured history retention. Jobs/dedupe and backup/provider retention need the client deployment's policy. Cleanup runs in bounded batches; monitor scheduler and backlog. Contact erasure removes dependent interaction content and account links; reviewed campaign copies are redacted where that contact appeared. Content-free retry fingerprints remain to stop late provider callbacks recreating erased content.

## WordPress activation

`marketing-data` is a tier-neutral engine required by `email-automation`, `email-agent-premium`, `whatsapp-engine` and through it both WhatsApp tiers; selecting any of them includes it automatically. Run the client's normal `bun run agency sync` and deploy generated files. Do not hand-edit generated mu-plugins. The InnoDB `{$wpdb->prefix}agency_marketing` table is installed lazily on init; ordinary activation hooks are not required. Email automation still needs its own enabled/published/active state.

Open **Tools → Marketing History**. Administrator-only access grants/revocations use the `manage_agency_marketing` capability for a chosen existing WordPress user. Credential settings remain in the owner-managed Client Settings/module configuration. Declare server-only `AGENCY_MARKETING_DATA_RESEND_API_KEY` and `AGENCY_MARKETING_DATA_WEBHOOK_SECRET`, or use the module's sensitive settings. Configure the Resend callback at `/wp-json/agency-marketing/v1/receipts` (plain-permalink REST URLs also work). Subscribe to the same email events listed above. The generated settings loader uses `AGENCY_<MODULE>_<KEY>` environment names.

A configured Resend API key enables correlated API delivery with provider IDs and idempotency keys. Without it, the existing SMTP transport remains in use, message content/status is retained, and tracking is explicitly disabled for those SMTP messages. SMTP success proves transport acceptance only. The Email Delivery module's global disable switch still stops marketing sends, including API delivery. Never claim SMTP supplies Resend open/click events without a real provider integration.

Enable provider tracking on the sending domain, then declare `marketing-data.tracking_state` accordingly. Configure real server cron. The incoming-email worker runs once per minute; history/receipt cleanup runs hourly. Each run is bounded, so size/monitor workers for expected volume.

WooCommerce Account dashboard includes the account-link code widget. Plain WordPress can place `[agency_whatsapp_link]` on a logged-in account page. The widget uses the current signed-in user and a WordPress nonce. WordPress privacy export/erasure hooks and user deletion include this ledger and linked WhatsApp history; backups and provider-side copies remain part of the client policy.

## Verification boundary

Local tests use synthetic customers, mocked provider delivery and isolated databases. A native WordPress installation exercises the generated loader, InnoDB persistence, real REST permission callbacks and dashboard save/readback. The Shopify browser fixture uses the actual report route, actions and SQL but mocks Shopify authentication/API. Local tests/builds do not establish live Shopify installation, current Meta template approval, real mailbox rendering/delivery or real provider webhook configuration. Complete those acceptance checks in the client installation before activation.

Official contracts: [Resend verification](https://resend.com/docs/webhooks/verify-webhooks-requests), [event types](https://resend.com/docs/webhooks/event-types), [tracking](https://resend.com/blog/open-and-click-tracking), [Svix signatures](https://www.svix.com/guides/receiving/receive-webhooks-with-javascript-nodejs/), [Meta template status](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/), [Shopify customer metafields](https://shopify.dev/docs/apps/build/metafields).

Local dashboard evidence: [verification notes and screenshot](evidence/marketing-history-2026-11-22/README.md).
