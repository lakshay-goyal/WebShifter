---
title: "Troubleshooting by symptom"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Route common failures to the right code, source, and verification boundary."
sources: ["hydrogen-data", "hydrogen-account", "app-router", "functions", "flow-auth", "pixels", "checkout-kit-lifecycle", "agent-auth", "inventory-set"]
repo_paths: ["apps/storefront/app/lib/shop.ts", "apps/storefront/app/lib/cart-handlers.ts", "apps/admin/extensions/workflow-action/shopify.extension.toml", "apps/admin/Dockerfile", "packages/ucp/src/index.ts"]
tags: ["shopify", "operations"]
api_versions: ["2026-10", "v4"]
---

# Troubleshooting by symptom

| Symptom | Inspect first | Likely boundary / next check |
|---|---|---|
| Production shows fictional products | `shop.ts`, worker binding names | Missing private token or forced/mock domain; verify real mode without logging token |
| Product exists in Admin but not UI | Publication/channel/market and selected Storefront token | Active is not published/available everywhere; check query errors separately |
| Wrong currency or language | `@inContext` in every affected query, request i18n | Root alone is localized; align cart/scripts/URLs/formatting |
| Login works but checkout is guest | Cart/account shared customer-session wiring | Current cart handlers lack the coordinator |
| Account unavailable locally | HTTPS origin, shop/client/session secret | Mock mode has no account API; verify registered callback and trusted proxy origin |
| Cart resets or analytics loses continuity | Platform handler/response headers and cookies | Preserve multiple Set-Cookie, proxy endpoints, and root provider |
| Query returns 200 but UI fails | GraphQL `errors`, mutation userErrors, null state | Transport success is not domain success |
| App loads outside Admin but fails embedded | App Bridge layout, auth, boundary headers | Verify ID tokens and template route nesting |
| Background job loses access | Installation/scope/token refresh lifecycle | Stop revoked jobs; do not bypass with posted shop |
| Function builds but has no effect | Deployed version + enabled owning resource | Create/update discount/customization/validation and test real eligibility |
| Checkout block missing | Target, plan, app install, editor placement | Deployment is not placement; version/capabilities may differ |
| Flow action never works | Placeholder runtime_url, auth, enabled workflow | Implement reachable `authenticate.flow` endpoint and idempotent processing |
| Sidekick link opens 404 | `/edit/{id}` route and schema parameter mapping | Placeholder substitution/destination UI need implementation |
| Pixel sends nothing | Scopes, created pixel/settings, consent | Strict sandbox cannot run a DOM-dependent vendor script |
| Checkout Kit fails in Expo Go | Native development binary | Rebuild for native dependencies and test device/offsite links |
| Checkout dismissed but no order | Complete/fail/dismiss separation | Dismiss is not purchase; verify authoritative order |
| Docker build fails | Inherited npm/Node22 admin Dockerfile vs Bun workspace | Design monorepo packaging and lockfile/runtime intentionally |
| UCP discovery succeeds but tool missing | Profile/capability negotiation and auth tier | Discovery alone grants no tool/payment/order authority |
| ERP stock drifts | Source-of-truth/delta choice and expected quantity field | `2026-10` uses changeFromQuantity; reconcile races/duplicates |

## Investigation method

Reproduce with a minimal legitimate request, capture sanitized correlation/error information, inspect the owning note and exact current source, and verify code against the selected API version. Separate transport, authorization, schema, userErrors, configuration, activation, and data-state failures. Do not “fix” a missing feature by inventing success or broadening permissions indiscriminately.

For a production incident, establish the affected client/environment and authorized scope, prefer reversible containment, preserve useful evidence, reconcile any ambiguous writes, and record the durable fix and manual verification. Update the relevant wiki note and consistency register so future agents start with the resolved knowledge.

## Related notes

[[01-Repository/Consistency Register]] · [[08-Operations/Observability and Recovery]] · [[08-Operations/Verification Matrix]]

## Official sources

- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
- [app-router](https://shopify.dev/docs/api/shopify-app-react-router) · [[90-Sources/app-router]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [flow-auth](https://shopify.dev/docs/apps/build/flow/actions/endpoints) · [[90-Sources/flow-auth]]
- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]
- [agent-auth](https://shopify.dev/docs/agents/profiles/auth-and-rate-limiting) · [[90-Sources/agent-auth]]
- [inventory-set](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/inventorySetQuantities) · [[90-Sources/inventory-set]]

## Repository evidence

- [apps/storefront/app/lib/shop.ts](../../apps/storefront/app/lib/shop.ts)
- [apps/storefront/app/lib/cart-handlers.ts](../../apps/storefront/app/lib/cart-handlers.ts)
- [apps/admin/extensions/workflow-action/shopify.extension.toml](../../apps/admin/extensions/workflow-action/shopify.extension.toml)
- [apps/admin/Dockerfile](../../apps/admin/Dockerfile)
- [packages/ucp/src/index.ts](../../packages/ucp/src/index.ts)
