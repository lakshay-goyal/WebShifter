# Email Agent Premium

Optional `email_agent_premium` bridge to the separately hosted Python service.
Open **Apps → agency app → Email Agent Premium** (`/app/email-agent-premium`).
Read [activation and configuration](../../../../../docs/email-agent-premium.md).

The feature provides reports/insights, audiences/RFM/recommendations, adaptive
journey drafts, campaign previews/approval/queue/cancel, controlled experiments,
calendar/brand/sending-policy settings, sender audits and operations. It uses the
existing verified online session and marketing grants. Connection/settings/privacy
and live-delivery policy changes require the owner. Provider/OpenAI credentials
stay in Python; feed/worker/API tokens remain in server-only environment variables.

| Source | Responsibility |
|---|---|
| `premium-connection-and-api-client.server.ts` | Resolve the verified shop's fixed tenant and server secret references; allowlisted bounded HTTP operations. |
| `premium-workspace-repository.server.ts` | Persist enablement, schedule ownership, job claims and privacy/lifecycle queues in shop-scoped MarketingRecord storage. |
| `premium-application-factory.server.ts` | Assemble the connection, repositories, native suppression/workflow adapters, feed and background services. |
| `premium-snapshot-feed.server.ts` | Normalize retained native email/interaction evidence into the Python Snapshot contract. |
| `premium-feedback-and-jobs.server.ts` | Sync remote suppressions/history and run explicit, deduplicated jobs. |
| `premium-lifecycle-integration.server.ts` | Capture already-verified interactions and queue customer/shop privacy and uninstall protection. |
| `premium-dashboard-request-handlers.server.ts` | Authorize native dashboard requests and dispatch named commands. |
| `EmailAgentPremiumDashboardPage.tsx` | Render the client-facing management interface and sandboxed campaign previews. |

It depends only on shared infrastructure and [`../email-engine`](../email-engine/README.md), never on the one-time
`features/email-marketing` folder, so it works for premium clients that do not ship the native flow builder.
Verified storefront events reach it through `capturePremiumVerifiedAutomationEvent` in
`api.email-automation.event`; marketing-history maintenance runs from `api.agents.worker?mode=marketing-history`
(scheduler job `marketing`).

Defaults are disabled; selecting this feature does not deploy Python, install a
cron, configure scopes or enable live sending. `tests/email-agent-premium` uses
isolated SQL, synthetic records, fake Shopify auth and fake HTTP. No live Shopify
installation, provider delivery or real recipient is used.
