---
title: "UCP discovery, profiles, and buyer agents"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Discovery is only the first step; negotiate capabilities and authorized catalog/cart/checkout/order tools."
sources: ["agents-overview", "agent-profile", "agent-auth", "agent-global-catalog", "agent-storefront-catalog", "agent-cart", "agent-checkout", "agent-orders", "agent-order-webhooks"]
repo_paths: ["packages/ucp/src/index.ts", "packages/ai/src/index.ts"]
tags: ["shopify", "agents"]
api_versions: []
---

# UCP discovery, profiles, and buyer agents

## Current helper

`discoverShopifyUcp` validates a `myshopify.com` hostname, fetches `https://<shop>/.well-known/ucp` with redirects rejected, checks HTTP success, and returns `unknown` JSON. It does not validate the response schema, negotiate capabilities, authenticate a buyer/agent, manage a cart, or complete checkout.

## Profiles and negotiation

The merchant/business profile advertises protocol version, services, capabilities, payment handlers, and keys. The agent/platform profile is hosted at a reachable HTTPS URL and declares the agent's supported capabilities. Shopify selects a compatible intersection and prunes dependent extensions whose parent capability is absent.

UCP version dates (such as the captured 2026-08-25 examples) are **not** quarterly Admin API versions. Use the negotiated schema and exact tool contract; copying a draft example into a stable session can fail. Every relevant MCP tool request includes the documented agent profile metadata.

## Workflow

1. Discover business capabilities and validate untrusted JSON/URLs.
2. Host a minimal truthful platform profile; negotiate and inspect available tools.
3. Use Global Catalog for cross-merchant discovery or Storefront Catalog for a specific store.
4. Use Cart MCP for exploration, line/context changes, and estimates.
5. Create Checkout only when the buyer is ready; satisfy required inputs and authorization.
6. Complete payment only with required token permissions and explicit buyer approval; inspect protocol and business outcomes.
7. Retrieve permitted orders and verify signed order notifications; reconcile missed deliveries.

## Boundaries

Auth tiers determine catalog/cart/checkout/order access and rate limits. Token-tier merchant calls need the documented trusted buyer IP header. Signed/anonymous access cannot simply call every financial/order tool. Order MCP is scoped to orders placed through the agent, not universal buyer history or Admin order access.

Follow tool-specific idempotency requirements for consequential operations; Cart and Checkout schemas/statuses are distinct. A successful JSON-RPC result can still contain business errors/messages. Never fabricate checkout or order success from a transport 200.

## Hardening

Allowlist/validate discovery hosts and endpoint schemes, bound response size/time, validate schemas, avoid arbitrary endpoint token forwarding, scope durable state by buyer/shop, redact cart/session secrets, and test malformed/unsupported profiles. No real buyer-agent session was created by this vault task.

## Related notes

[[07-Agents/UCP Tool Contracts]] · [[07-Agents/AI Service and Tool Safety]] · [[02-Architecture/Identity and Trust Boundaries]]

## Official sources

- [agents-overview](https://shopify.dev/docs/agents) · [[90-Sources/agents-overview]]
- [agent-profile](https://shopify.dev/docs/agents/profiles) · [[90-Sources/agent-profile]]
- [agent-auth](https://shopify.dev/docs/agents/profiles/auth-and-rate-limiting) · [[90-Sources/agent-auth]]
- [agent-global-catalog](https://shopify.dev/docs/agents/catalog/global-catalog) · [[90-Sources/agent-global-catalog]]
- [agent-storefront-catalog](https://shopify.dev/docs/agents/catalog/storefront-catalog) · [[90-Sources/agent-storefront-catalog]]
- [agent-cart](https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp) · [[90-Sources/agent-cart]]
- [agent-checkout](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp) · [[90-Sources/agent-checkout]]
- [agent-orders](https://shopify.dev/docs/agents/orders/order-mcp) · [[90-Sources/agent-orders]]
- [agent-order-webhooks](https://shopify.dev/docs/agents/orders/order-webhooks) · [[90-Sources/agent-order-webhooks]]

## Repository evidence

- [packages/ucp/src/index.ts](../../packages/ucp/src/index.ts)
- [packages/ai/src/index.ts](../../packages/ai/src/index.ts)
