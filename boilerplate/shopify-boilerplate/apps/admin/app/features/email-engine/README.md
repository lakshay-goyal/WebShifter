# Email engine (tier-neutral)

Email code that shared infrastructure, engine routes and premium add-ons need in **every** tier. It never imports
`features/email-marketing` (one-time) or `features/email-agent-premium`; tier code is reached only through
[`app/lib/optional-plugin-hooks.server.ts`](../../lib/optional-plugin-hooks.server.ts).

| Source | Responsibility |
| --- | --- |
| [email-runtime-settings.server.ts](email-runtime-settings.server.ts) | `getEmailRuntimeSettings(shop)` / `getEmailDeliveryCredentials(shop)` read boundary plus quiet-hours and global-cap scheduling. |
| [email-sender-and-delivery-settings.ts](email-sender-and-delivery-settings.ts) | Validate sender identity, postal address, reply-to settings and recovery inactivity limits. |
| [email-storefront-signed-request.server.ts](email-storefront-signed-request.server.ts) | Verify HMAC-signed storefront server requests (per-shop bridge secret or env default). |
| [email-automation-event-contract.ts](email-automation-event-contract.ts) | Verified event shape, storefront/server event lists and `isAuthenticatedEmailAutomationEvent`. |
| [email-runtime-clock-and-defaults.ts](email-runtime-clock-and-defaults.ts) | Timezone clock, render error type and delivery-setting defaults (re-exported by the native renderer/profile). |
| [email-commerce-webhook-context.ts](email-commerce-webhook-context.ts) | Type of the HMAC-verified webhook context handed to email hooks. |
| [email-automation-job-queue.server.ts](email-automation-job-queue.server.ts) | Store re-queue of expired/held email jobs (agents dashboard). |
| [native-email-plugin-hooks.server.ts](native-email-plugin-hooks.server.ts) | Call the optional one-time hooks `enrollNativeEmailAutomationEvent` and `handleNativeEmailCommerceWebhook`; no-ops without the plugin, errors propagate so callers retry. |

Engine routes: `api.email-automation.event` (verify → premium hook → native hook, `{queued}` is 0 without the
one-time plugin), `api.email-automation.receipts`, `api.marketing-link`, and the `webhooks.*` commerce topics.
Marketing-history maintenance for premium clients runs from `api.agents.worker?mode=marketing-history`.
Test: `bun test tests/email-engine`.
