---
title: "UCP catalog, cart, checkout, and order contracts"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use negotiated schemas and distinguish protocol errors from business outcomes."
sources: ["agent-global-catalog", "agent-storefront-catalog", "agent-cart", "agent-checkout", "agent-orders", "agent-order-webhooks", "agent-auth"]
repo_paths: ["packages/ucp/src/index.ts"]
tags: ["shopify", "agents"]
api_versions: []
---

# UCP catalog, cart, checkout, and order contracts

| Stage | Tools captured in official guides | Key boundary |
|---|---|---|
| Global/store catalog | `search_catalog`, `lookup_catalog`, `get_product` | Product/variant selection and current merchant offers; inferred fields are discovery signals |
| Store locations | `search_locations`, `lookup_locations` where available | Physical-location/capability conditions; not universally listed |
| Cart | `create_cart`, `get_cart`, `update_cart`, `cancel_cart` | Exploration/estimated totals; not a payment transaction |
| Checkout | `create_checkout`, `get_checkout`, `update_checkout`, `complete_checkout`, `cancel_checkout` | Short-lived transaction; required buyer/payment authorization |
| Order | `get_order` | Token-tier capability/scope; orders originated by that agent |

## Schema discipline

Read tool schemas from the negotiated endpoint/reference. Do not copy response-only fields into input. The current checkout guide distinguishes response-only buyer/payment-display fields and fulfillment input requirements. An `update_cart` request can have replacement semantics for line/context data; preserve required existing state according to the actual schema rather than assuming a patch.

Use actual returned IDs, currency/amount units, variants, status/messages, and totals. UCP catalog prices can use minor-unit representations; do not reuse Storefront decimal-string formatting blindly. Market/localization context is a pricing/availability hint and is not necessarily the shipping address.

## Errors and retry

Handle HTTP/JSON-RPC errors separately from a `result` containing business error messages. The Cart guide explicitly permits not-found/expired business outcomes inside a successful result. Obey Retry-After and bounded backoff/jitter. Reconcile ambiguous completion before retrying a purchase.

Current guides require idempotency metadata for cancel cart and complete/cancel checkout; use the exact request path, key format, and tool requirements. Do not invent a universal idempotency header from a different API.

## Order and webhook authority

Order MCP needs the declared order capability and required token scope; it cannot fetch arbitrary storefront or cross-channel customer history. Agent order webhook HMAC uses the applicable global app secret and raw body. Keep that credential separate from a shop app's secret, and verify the specific header/retry contract.

Implement typed protocol adapters, fixture/schema validation, isolation and replay tests, and an explicit approval boundary before exposing tools to a model. The current repository has only discovery, so this entire tool layer remains future implementation work.

## Related notes

[[07-Agents/UCP and Buyer Agents]] · [[07-Agents/AI Service and Tool Safety]] · [[06-Commerce/Payments and Refunds]]

## Official sources

- [agent-global-catalog](https://shopify.dev/docs/agents/catalog/global-catalog) · [[90-Sources/agent-global-catalog]]
- [agent-storefront-catalog](https://shopify.dev/docs/agents/catalog/storefront-catalog) · [[90-Sources/agent-storefront-catalog]]
- [agent-cart](https://shopify.dev/docs/agents/carts-and-checkout/cart-mcp) · [[90-Sources/agent-cart]]
- [agent-checkout](https://shopify.dev/docs/agents/carts-and-checkout/checkout-mcp) · [[90-Sources/agent-checkout]]
- [agent-orders](https://shopify.dev/docs/agents/orders/order-mcp) · [[90-Sources/agent-orders]]
- [agent-order-webhooks](https://shopify.dev/docs/agents/orders/order-webhooks) · [[90-Sources/agent-order-webhooks]]
- [agent-auth](https://shopify.dev/docs/agents/profiles/auth-and-rate-limiting) · [[90-Sources/agent-auth]]

## Repository evidence

- [packages/ucp/src/index.ts](../../packages/ucp/src/index.ts)
