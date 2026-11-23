# Conversation analysis and implementation coverage

Source: [WhatsApp Marketing Agent Plan](https://chatgpt.com/c/6afe8074-3bf8-83ec-b379-604d066108d0).
All five turns were inspected through the connected reader; the first two long
responses were read in full through the signed-in browser because the reader
truncated them. The chat describes an attached 24-section PRD; that attachment's
body was not retrieved, so this coverage claims the conversation text and visible
PRD summary, not unseen attachment contents. The current user request selects
Python/OpenAI/LangChain/LangGraph, a separate folder and three implementation
sub-agents, superseding the chat's earlier preference for build-time skills only.

## Existing system versus premium

Read-only inspection covered `agency/agents/whatsapp_agent` README, AGENTS,
admin handoff and messaging rules; the current Shopify/WordPress marketing-history
documentation; and the dated local plugin implementation/audit reports.

| Area | Existing WhatsApp authoring agent | New premium service |
|---|---|---|
| Purpose | One-time deterministic support flow design | Recurring monitoring and managed growth operations |
| Execution | Dependency-free Node validation/simulation/export | Hosted Python jobs and FastAPI with LangGraph reviews |
| AI | Coding harness at authoring time | Optional bounded OpenAI review, catalog selection and lead extraction |
| Outputs | Knowledge, menus, templates, tests, draft handoff | Daily/weekly/monthly reports, segments, briefs, experiments and campaigns |
| State | Per-client file packages and manifest hashes | Tenant-scoped durable snapshots, jobs, approvals, outbox, events and audits |
| Sending | None in authoring toolkit | Independent Meta approved-template sender; explicit requested service replies |
| Existing plugins | Execute published support flows and retain histories | Consumed read-only; no code or configuration changed |

The newer plugins already retain message history, selections/transitions, identity
links, consent and approved-template campaign operations. Their per-conversation
download does not expose every ledger. This service does not invent a dashboard
API, scrape private databases or treat an internal export bundle as provider approval.

## Point-by-point map

| Conversation point | Implementation and practical boundary |
|---|---|
| Acquisition through ads, QR, widgets and social links | Referral metadata ingestion, lead extraction/scoring and funnel reports. Installation/ad buying belongs to existing client integrations; no ad spend or widget changes. |
| Lead magnets and qualification questionnaires | Evidence-backed lead fields, transparent scoring, optional structured OpenAI extraction and human quote routing. No inferred consent or purchase propensity. |
| Abandoned checkout/cart/browse recovery | `CustomerJourneyCampaignPlanner` proposes only verified events with consent; completion cancels recovery; send policy rechecks evidence. Creation/update webhooks never establish abandonment. |
| Shopify reconciliation | Paginated GraphQL customers, product variants, orders and abandoned checkouts; current scopes/access required. GraphQL checkout IDs are not webhook tokens; no guessed correlation. |
| CatalogProduct recommendations/comparison | Deterministic real catalog ranking or OpenAI ID selection, then deterministic rendering of actual prices/stock/facts. Unknown IDs or unavailable items hand off. |
| Cross-sell, upsell and bundles | Shopping comparison plus product/event campaign briefs; operator selects real products and approved parameters. No invented discount, bundle price or order mutation. |
| Promotions and discount optimization | OutboundMarketingCampaign drafts, schedules, reviewed parameters and controlled experiments. Creating a discount or changing price needs a future write adapter and separate business approval. |
| COD confirmation | Existing transactional runtime remains owner. Imported responses can be measured; premium does not confirm a live fulfillment operation. |
| Price-drop/back-in-stock | Explicit requested events and verified current catalog; a price-drop brief requires supplied previous price. CatalogProduct facts are hashed at review and checked again before send. |
| Win-back, VIP and dynamic segmentation | Observed RFM, recency, frequency, currency-specific value and event-driven invitations. No unsupported predictive CLV/churn model. |
| Replenishment and reordering | Supplied due events and real available products; cadence is evidence, not invented consumption prediction. |
| Birthday, anniversary and seasonal | Explicit due events/business-approved schedule facts; no guessed dates, cultural calendar, eligibility or offer. |
| Loyalty, referrals, subscription reminders | Canonical evidenced events and approved templates; no points grants, referral payouts or subscription mutations. |
| CatalogProduct education and care | Verified product facts/template drafts and explicit education events; no fabricated care/warranty policy. |
| Surveys, review requests and research | Due-event briefs, observed CSAT/NPS, supplied feedback topics and review reporting. Responses need existing capture/feed integration. |
| B2B/wholesale | Explicit quote-followup/reorder events, explainable lead fields and human quotation handoff. No autonomous binding quote. |
| CustomerOrder/payment/shipping/delivery/returns/OTP | Existing runtime retains sending ownership to avoid duplicates. Premium measures supplied records and reads verified order status; it does not issue OTPs or modify orders. |
| AI support and natural-language order questions | Grounded read-only support triage with tenant/customer association; sensitive requests and unknown policies escalate. No general unsupervised support chatbot replaces the plugin. |
| Complaint/sentiment/quality | Supplied classified feedback and evaluated AI cases, handoff/path/failure metrics, weekly improvement recommendations. The initial build does not claim a trained sentiment model or infer correctness from resolution labels. |
| Customer handoff and window | Durable human pause/cancel and explicit authorized resume; service replies require current customer inbound within 24 hours. Templates alone do not reopen the window. |
| WhatsAppMessageTemplate agent | Fact-based DRAFT generation, live approved-template status retrieval, locale/category/account/parameter checks. Meta submission/approval remains external; unsupported rich templates fail explicitly. |
| OutboundMarketingCampaign agent | Immutable reviewed audience/content/configuration digest, approval, scheduled expiry, durable per-recipient outbox, pause/cancel and source refresh. |
| Segmentation agent | Observed RFM and independently scoped channel permission; unknown remains unknown. |
| Journey agent | Injectable strategies over canonical evidence; proposals do not enqueue themselves. |
| Shopping/lead agents | Narrow schema-bound OpenAI tasks with no action tools, source grounding and budget allowance; offline equivalents are available. |
| Analytics agent | Delivery/read/reply/click/failure/opt-out, paths, handoff, surveys, retention and costs with explicit cohort denominators and unavailable values. |
| Evaluation agent | Preimplementation datasets/graders and tests, adversarial cases and critical gates; offline evaluation is not a measured live-model quality claim. |
| Daily monitoring | No LLM required; calculated metrics, exceptions, source warnings, pending handoffs and outbox alerts. |
| Weekly review | LangGraph collection/calculation/reasoning/publishing; bounded AI hypotheses with actual metric evidence, owner, success rule and approval requirement. |
| Monthly strategy | Same review pipeline over prior calendar month, retention/cost evidence and experiment summaries. |
| Controlled A/B experiments | Frozen tenant-specific assignment and evaluation window, control/variant/no-message holdout, minimum sample, ITT denominators and no automatic rollout. Holdouts cannot enter treatment campaigns. |
| Revenue and ROI | Currency-separated net/attributed revenue; campaign attribution is observational and source-tagged. Incrementality requires valid holdout evidence; unavailable margins/profit/ROI stay null. |
| Email/WhatsApp coordination | `MarketingChannelRecommendationService` proposes a channel using independent permissions/recent outreach. Existing imported outbound messages count toward fatigue. No email sends or other-agent modifications. |
| Central CRM | Tenant/role-scoped report/operation APIs and optional authenticated report webhook, stable idempotency key; receiver integration is configured externally. |
| Credential API | Connection metadata/API URL and readiness; server resolves per-tenant env references. Raw secrets are never returned to callers. |
| Supabase | Direct Postgres repository, private schema, RLS tenant context and transactional advisory locks. SQLite is local development. No existing Supabase project modified. |
| CustomerActivityEvent reliability | Raw HMAC verification, bounded ingress, tenant-bound shop/WABA/phone, stable event dedupe, early receipt reconciliation and monotonic status observations. |
| Spend and frequency | Atomic premium reservations, configured currency/rate ceiling, contact weekly cap and tenant daily cap; observed upstream sends count. Unknown provider bills are not replaced by invented rates. |
| Opt-out and privacy | STOP overlays survive stale imports; local erasure tombstones prevent recreation; history retention and report artifact cleanup. Platform/provider/backups require their own privacy operations. |
| Telemetry | Structured allowlisted audit rows, correlation IDs, OpenTelemetry spans and AI request/token usage records. Customer text/secrets are excluded from operational logs. |
| Q1–Q8 route decisions | ADR and compatibility validator; MANAGED_RUNTIME + META_CLOUD_API working route, Shopify first. Native/plugin execution fails explicitly without fallback. |
| WordPress support | Existing conversation exports or canonical authorized HTTPS feeds; no PHP/plugin edits, Docker WordPress setup or native WooCommerce workflows. |
| SOLID, factories, naming and learning | Architecture written first; focused ports/classes, construction registries, injected collaborators, readable feature modules, tests and extension guide. |
| Adjacent Status/Channels/Flows/creatives/affiliates | ClientPerformanceReport/calendar ideas and imported evidence only. These are separate provider surfaces, not implemented publishing/ad/creative APIs. |
| Self-improvement | Measured proposals and reviewed campaigns. No autonomous code rewriting, budget increase, policy edits or winner rollout. |
| Commercial packaging | No invented pricing, included quantities, guaranteed uplift or unlimited support. Usage/hosting remain configured client responsibilities. |

## Verification boundaries

The Python service has an offline full-flow demo, adapter contract tests, signed
webhook integration tests, tenant/role tests, send/erasure race tests and independent
synthetic model graders. Live Shopify/Meta/OpenAI acceptance, actual Supabase
connection/schema verification and scheduled deployment require client configuration.
The SQL adapter is not described as a remotely verified deployment.

Price examples and platform claims in the source chat were not copied as universal
truth. Actual cost ceilings are operator-supplied inputs; current official sources
are linked in SOURCES.md, MESSAGING.md and OPERATIONS.md.
