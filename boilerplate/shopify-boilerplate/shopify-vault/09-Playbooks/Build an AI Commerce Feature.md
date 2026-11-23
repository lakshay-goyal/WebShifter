---
title: "Playbook — build an AI commerce feature"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "Choose developer, merchant, or buyer-agent context and enforce tool authority in code."
sources: ["ai-overview", "sidekick-data-guide", "sidekick-actions-guide", "agent-profile", "agent-checkout", "app-security"]
repo_paths: ["apps/agent-service/src/server.ts", "packages/ai/src/index.ts", "packages/ucp/src/index.ts"]
tags: ["shopify", "playbooks"]
api_versions: []
---

# Playbook — build an AI commerce feature

## Choose the system

For coding assistance use the wiki plus live Shopify docs/schema tools. For merchant interaction use Sidekick or an authenticated admin feature. For buyer commerce use a storefront assistant and supported Storefront/UCP tools. These are different systems; the local health shell does not implement any of them beyond reporting policy.

## Define authority

Write a tool matrix for catalog reads, cart changes, merchant writes, and financial actions. Specify verified actor/tenant, required permissions, input/output schema, confirmation/approval, idempotency, timeout, limits, and audit. Keep model credentials server-only and do not let the model choose a credential/domain pair.

## Implement bounded execution

Choose provider/runtime from current documentation, add authenticated request/session state, schema validation, cancellation, bounded tool steps/time/concurrency/spend, honest streaming/error UI, and durable state where required. Enforce policy in the tool executor. Treat retrieved product/merchant content and external docs as untrusted data.

For UCP, host a truthful profile, negotiate capabilities, validate schemas, satisfy auth/buyer-IP and metadata, and handle protocol/business errors separately. Keep exploration in Cart; perform checkout only when ready and approved. For Sidekick, implement its sandboxed read/action contracts and actual intent UI.

## Approval

Prepare a concrete action proposal and bind approval to actor, tenant, current resource/amount/currency, exact action, and expiry. Revalidate before execution; changed terms need renewed authorization. A prompt instruction or exported policy constant is insufficient enforcement.

## Evaluate

Test unavailable products/variants, price hallucination, injection, malformed tool input, missing scopes, cross-shop access, unapproved payment/refund, stale approval, retry duplication, expired cart, provider outage, cost limits, and ambiguous success. Use returned Shopify state as truth. Persist verified lessons and remaining gaps in the vault; do not store secrets/customer transcripts in raw research.

## Related notes

[[07-Agents/AI Service and Tool Safety]] · [[07-Agents/UCP and Buyer Agents]] · [[07-Agents/Sidekick Extensions]]

## Official sources

- [ai-overview](https://shopify.dev/docs/apps/build/ai) · [[90-Sources/ai-overview]]
- [sidekick-data-guide](https://shopify.dev/docs/apps/build/sidekick/build-app-data) · [[90-Sources/sidekick-data-guide]]
- [sidekick-actions-guide](https://shopify.dev/docs/apps/build/sidekick/build-app-actions) · [[90-Sources/sidekick-actions-guide]]
- [agent-profile](https://shopify.dev/docs/agents/profiles) · [[90-Sources/agent-profile]]
- [agent-checkout](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp) · [[90-Sources/agent-checkout]]
- [app-security](https://shopify.dev/docs/apps/build/security) · [[90-Sources/app-security]]

## Repository evidence

- [apps/agent-service/src/server.ts](../../apps/agent-service/src/server.ts)
- [packages/ai/src/index.ts](../../packages/ai/src/index.ts)
- [packages/ucp/src/index.ts](../../packages/ucp/src/index.ts)
