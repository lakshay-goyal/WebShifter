# Conversation analysis and implementation map

Integration update, November 22: the subsequent user request authorizes optional
`email_agent_premium` plugins in both boilerplates. See `PLUGIN_CONNECTION.md` for
their native dashboards, feed contracts, recurring jobs and privacy propagation.
The original authoring toolkit remains unchanged; the initial service-only scope
below records the baseline preceding this extension.

Source: [Ecommerce Email Automation Strategy](https://chatgpt.com/c/6af97b9a-466c-83ec-a4a1-a0a3cf01e70f).
The complete response, including sections 8–12, was read in the user's signed-in
browser after the connected chat reader truncated its copy. The user's newer
instructions choose Python, OpenAI API, LangChain/LangGraph, separate repository,
SOLID, factories, and three implementation sub-agents. Those choices supersede the
conversation's illustrative Node.js/BullMQ/PostgreSQL stack.

## Current agent versus premium

The current `agency/agents/email_agent/README.md`, `AGENTS.md`, toolkit contracts
and `docs/BOILERPLATE_RUNTIME.md` were inspected read-only.

| Area | Existing email agent | This premium service |
|---|---|---|
| Purpose | One-time static authoring and handoff | Recurring measurement and managed improvement |
| Reasoning | Coding harness follows eleven skills | Scheduled LangGraph pipeline; OpenAI structured interpretation |
| Outputs | Evidence-backed business profile, design tokens, workflow JSON, MJML/HTML/text, workbook, integration handoff | Daily/weekly/monthly reports, segments, recommendations, campaign drafts, experiment plans and metrics |
| Runtime | Deterministic kit; deployed client runtime executes supported events | Python service with durable report jobs, approvals, outbox and provider feedback |
| Integrations | File-based handoff; client adapters execute published static packages | Read-only Shopify/WooCommerce APIs, normalized file/HTTPS feeds, signed Resend callbacks |
| Sending | Authoring toolkit sends nothing | Reviewed marketing campaigns plus configured-contact operational reports |
| State | Per-store output manifest and release gates | Tenant-scoped SQLite records, jobs, immutable experiment specifications, version hashes and audit |
| Changes made | None | All new implementation lives under `Email Agent Premium/` |

The old authoring schemas intentionally support more features than every client
runtime can execute. This service does not silently relax a canonical workflow to
fit a plugin. It does not rewrite or activate static plugin workflows. New premium
campaigns use the independent hosted outbox; native OTP/order notifications remain
with their existing owners to avoid duplicate sends.

## Complete point-by-point map

| Conversation point | Implementation / boundary |
|---|---|
| 1. Transactional versus marketing | Message category and isolated premium marketing outbox. Transactional execution remains platform-owned. |
| 2. Account/security and order lifecycle | Measured if supplied; existing client runtime retains sending ownership. Premium does not duplicate OTPs, receipts or shipping notifications. |
| 2. Welcome, post-purchase thanks, product care, reviews | Evidence-gated `PostPurchaseJourneyService`, subscribed-event welcome, approved instructions and live stock checks. |
| 2/5. Browse/cart/checkout recovery | Verified events, new/loyal/high-value recovery objectives, purchase/recovery cancellation and send-time guards. No invented anonymous browsing history. |
| 2/5. Cross-sell and upsell | Category/order-history recommendations and verified higher-priced alternatives. Only real, available products. |
| 2/5. Win-back and replenishment | Observed RFM recency, supplied replenishment cycles, new-purchase cancellation. Predictive churn/LTV is not claimed from sparse history. |
| 2/5. Price drop and back in stock | Explicit requested-notification events, catalog availability, verified current price and send-time recheck. |
| 2/5. Birthday, anniversary, VIP, rewards, referrals | Verified events/segments and approved program terms; no inferred birthday or invented reward. |
| 2/5. B2B | Quote follow-up, supplied reorder cadence, approved-account nurture and approved wholesale facts. |
| 2/5. Newsletters, launches, seasonal campaigns | Approved objectives/dates/facts, calendar proposals, AI/offline draft classes, separate approval and scheduled queue. |
| 3. Platform-independent integration | Canonical Pydantic Snapshot/Customer/Product/Order/Message/Event contracts; read-only factories; custom storefronts can supply normalized HTTPS feeds. |
| 3. Event normalization/auth/dedup | Validated source contract; Standard Webhooks signature verification, stable IDs and durable duplicate handling. Store feeds use explicit authenticated existing endpoints; this repo installs no new store webhook routes. |
| 3. Customer profiles/consent | Actual consent state, dated consent merging, unknown stays unknown, permanent suppression until operator review, tenant isolation. |
| 3/8. Durable workflow state/versioning | Frozen campaign content and configuration approval digest, scheduled outbox, exact accepted content archive, per-message template version hash and experiment plan immutability. General branching plugin workflow execution remains the client runtime's responsibility. |
| 4. Static one-time package | Existing system preserved. No installer/plugin modifications in this scope. |
| 5A. RFM intelligence | New/returning/loyal/high-value/at-risk/discount-sensitive observed segments. No unsupported predictive propensity model. |
| 5B. Adaptive journeys | Injectable catalog, cancellation and segment strategy classes, proposal dedupe by original evidence and audience. Each executable campaign is reviewable. |
| 5C. Recommendations | Verified current price/currency/inventory and observed order/category relevance. Margin is used only when supplied, never guessed. |
| 5D. Experiments | Stable tenant-specific control/variant/holdout assignment, frozen window and primary metric, separate approved drafts, ITT results, sample and stopping rules, no automatic winner rollout. |
| 5E. Managed calendar | `CampaignCalendarService` and configured approved dates/objectives. Human approval remains necessary for new offers and changes. |
| 5F/6. Daily/weekly/monthly pipeline | `PremiumReviewGraph`: collect → analyze → reason → publish. Daily avoids LLM; inactive periods skip LLM. External cron examples run bounded tenant batches. |
| 6. 15–60 minute queue checks | `worker`, `reconcile`, operations endpoint; at most three definite transient submission attempts. Ambiguous submissions held for review. |
| 7. Deliverability/engagement | Explicit cohort denominators, unique observed opens/clicks, known automation/privacy filters, failures/bounces/complaints/opt-outs; unknown telemetry is null. |
| 7. Conversion/revenue | Single-currency net orders/refunds, click last-touch window, campaign/link IDs and UTM parameters. Attribution is observational, distinct from randomized incremental-revenue estimates. |
| 7. Retention/costs | Observed repeat purchasing and RFM, known sending/management/contribution inputs. Missing COGS/margin/costs stay unknown; no invented CLV or ROI. |
| 7. Weekly client report | Executive summary, campaign metrics, deliverability, retention, evidence-backed hypotheses, action owner/metric/success rule, caveats. Markdown/JSON/HTML and configured-recipient email. |
| 7. Central CRM | Tenant-authenticated report/operation APIs and JSON export. No existing CRM/plugin frontend edits. `--tenant all status` supplies internal portfolio operations. |
| 8. Data model | Tenant-scoped records cover sources/config, profiles/consents, products/orders/events, drafts/approvals, outbox/messages/feedback, experiments, reports and runs. SQLite persistent disk is the initial storage implementation. |
| 9. Opt-outs/preferences | Signed opaque non-expiring links, GET confirmation and POST opt-out, one-click headers, no unauthenticated opt-in. The initial preference page provides global marketing opt-out; granular category preferences require a future port implementation. |
| 9. SPF/DKIM/DMARC | Read-only `SenderDomainAuditor` reports provider-backed SPF/DKIM and tracking settings. DMARC remains unknown without independent DNS evidence; no domain changes are made. |
| 9. Frequency/quiet hours/priority | Cross-workflow mailbox caps, tenant timezone windows, per-submission policy recheck, source refresh before live sends; transactional priority remains isolated upstream. |
| 9. Privacy/retention | Persistent erasure tombstones, source-reimport protection, local history retention, preview/report cleanup. Source platform/provider/backups require their own privacy operations. |
| 9. Tenant security | Distinct tenant secret references, scoped SQL keys, viewer/operator routes, signed callbacks, bounded request sizes, no credentials in logs. Market-specific legal rules are configuration inputs, not generated legal advice. |
| 10. Operating costs | No always-on per-client LLM, deterministic metrics, inactive-period skip, per-tenant monthly call allowance, bounded prompts/output, usage records and configured costs. Real API usage/hosting/provider bills remain client/operator responsibilities. |
| 11. Phases and verification | Static foundation reused by boundary; mocked adapter/model/provider tests and end-to-end offline CLI flows. Live-store acceptance and actual deployment are separate operational steps. |
| 12. Commercial packaging | Service capabilities are documented without inventing a price, unlimited revision promise, guaranteed performance or unagreed campaign quantity. Caps/allowances are configurable per client. |

## Evidence and practical limits

The existing plugin audit at `website/reports/marketing-plugins-audit-2026-11-22`
records missing engagement feeds in the versions it inspected. It is dated
evidence, not proof about every current client deployment. Premium therefore
discovers capabilities from each configured source and explicit coverage instead
of assuming a plugin or provider dashboard exposes all its records.

Installing this folder does not create platform API scopes, enable provider
tracking, authenticate sender DNS, expose a private app database or refresh an
export feed. Those must already be authorized and configured for that client.
This repository supplies the consumers, contract, normalization, diagnostics and
honest unknown-data handling without modifying plugins.

No active mailbox reading-duration estimate, guaranteed causal uplift, predictive
CLV/churn model, arbitrary plugin workflow editing, unverified discount creation,
or automatic experiment rollout is represented as implemented.
