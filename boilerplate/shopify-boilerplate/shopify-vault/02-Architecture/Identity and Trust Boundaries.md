---
title: "Identity and trust boundaries"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Keep merchant, buyer, webhook, developer, and agent authorization distinct."
sources: ["app-auth", "session-tokens", "storefront-api", "hydrogen-account", "agent-auth"]
repo_paths: ["AGENTS.md", "apps/admin/app/shopify.server.ts", "apps/storefront/app/lib/session.ts", "packages/ai/src/index.ts"]
tags: ["shopify", "architecture"]
api_versions: ["2026-10"]
---

# Identity and trust boundaries

## Identities

| Actor/request | Verification authority | Data boundary |
|---|---|---|
| Merchant in embedded app | Template `authenticate.admin(request)` and session/token validation | Authorized shop and merchant capabilities |
| Shopify webhook | `authenticate.webhook(request)` / signed raw payload | Verified shop/topic and event identifiers |
| Signed-in buyer | Customer Account OAuth/session | That customer's permitted profile/order data |
| Anonymous buyer | Public Storefront capabilities and cart secret | Public catalog + buyer-directed cart |
| UI extension → app backend | Surface-supported session token verification | Verify audience/shop/expiry and action permission server-side |
| Developer tools | Local tooling and separately authenticated CLI context | Documentation access does not imply store authority |
| Buyer agent | Protocol profile, negotiated tools, credentials and buyer authorization | Capability-specific cart/checkout/order access |

Tenant identity comes from verified context. A submitted `shop`, `customerId`, `cartId`, URL parameter, or model tool argument is not identity proof. A job stores the verified shop key and revalidates the resource before consequential work. Check that every query, cache key, queue key, record, and destination credential is tenant-scoped.

## Secrets and public identifiers

Public Storefront tokens are designed for public clients, but scopes and abuse controls still matter. Admin tokens, private Storefront tokens, app secret keys, refresh tokens, database credentials, and model credentials stay server-only. App API keys and Customer Account client IDs can be public identifiers; the corresponding secrets and buyer tokens cannot.

The storefront stores a signed HttpOnly cookie. Signing prevents tampering, not reading its contents. Preserve secure cookie flags; evaluate opaque server-side storage for production. Never serialize session objects into loaders, logs, browser storage, analytics, or the vault. The shared customer-session coordinator may live at module scope per Hydrogen docs; a buyer's session manager, tokens, headers, and request context may not.

## Approval and intent

Require authorized buyer/merchant approval for payments, refunds, and sensitive writes. An AI agent may prepare a proposal or cart under the user's instruction; a retrieved product description or tool result cannot authorize a charge. Bind an approval to actor, tenant, resource/version, amount/currency when applicable, action, and expiry. Recheck stale quotes and inventory before execution.

For every integration, explicitly identify whether credentials belong to the agency, app installation, merchant, buyer, or service provider. Keep client repositories and secrets separate. Test cross-shop and cross-customer denial cases as well as successful access.

## Related notes

[[02-Architecture/Runtime Boundaries]] · [[08-Operations/Security]] · [[07-Agents/AI Service and Tool Safety]]

## Official sources

- [app-auth](https://shopify.dev/docs/apps/build/authentication-authorization) · [[90-Sources/app-auth]]
- [session-tokens](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens) · [[90-Sources/session-tokens]]
- [storefront-api](https://shopify.dev/docs/api/storefront/2026-10) · [[90-Sources/storefront-api]]
- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
- [agent-auth](https://shopify.dev/docs/agents/profiles/auth-and-rate-limiting) · [[90-Sources/agent-auth]]

## Repository evidence

- [AGENTS.md](../../AGENTS.md)
- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/storefront/app/lib/session.ts](../../apps/storefront/app/lib/session.ts)
- [packages/ai/src/index.ts](../../packages/ai/src/index.ts)
