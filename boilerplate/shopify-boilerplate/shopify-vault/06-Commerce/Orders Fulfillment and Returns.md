---
title: "Orders, fulfillment, and returns"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Treat order, payment, fulfillment, return, and refund lifecycles as related but distinct."
sources: ["orders", "fulfillment", "refund-create", "protected-data", "agent-orders", "customer-api"]
repo_paths: []
tags: ["shopify", "commerce"]
api_versions: ["2026-10"]
---

# Orders, fulfillment, and returns

Shopify's order is the authoritative commercial record. Payment authorization/capture, financial status, fulfillment status, cancellation, returns, refunds, and restocking are distinct state transitions. Do not derive them from one UI callback or a single “completed” boolean.

## Fulfillment model

Use the `FulfillmentOrder` model and relevant assigned/merchant-managed/third-party workflows from current docs. It represents work assigned for fulfillment, not merely the entire order. Routing, multiple locations, partial fulfillment, holds, rescheduling, shipment/tracking updates, and service acceptance can all matter.

A warehouse connector needs supported permissions, location mappings, item/line identifiers, idempotency, and a reconciliation process. Do not mark an order fully fulfilled because one shipment was created or update unrelated locations from a generic order event.

## Returns/refunds

A return authorization/request is not automatically a refund. A refund is not necessarily a physical restock, and cancellation may have separate fulfillment/payment implications. Design the client policy and exact Shopify resource transitions before writing code. Require authorized merchant approval for sensitive financial changes, and preserve original currency/transaction relationships.

The starter has no return-management service or refund UI. A customer-facing returns form must authenticate or verify order ownership and must not expose other orders by ID. A merchant tool must verify shop/resource/permission and inspect actual mutation results.

## Events and consistency

Persist verified order/fulfillment notifications, process idempotently, and tolerate duplicate/out-of-order status updates. Read current state before consequential actions where an old payload may be stale. Reconcile missed events with appropriate Admin queries under protected-data access and rate limits.

Keep Customer Account order history (buyer scope), Admin order management (merchant scope), and UCP Order MCP (orders originated by the agent, under negotiated authority) separate. They are not interchangeable history APIs.

## Verification

Test paid/unpaid/authorized orders, partial fulfillment, cancellation before/after fulfillment, partial refund, return without refund, restock choice, split shipments, duplicate warehouse callbacks, denied access, and uninstall. Observe actual Shopify resources and financial/fulfillment states. No such live workflow was executed for vault creation.

## Related notes

[[06-Commerce/Payments and Refunds]] · [[06-Commerce/Catalog and Inventory]] · [[04-Admin/Events and Webhooks]] · [[07-Agents/UCP and Buyer Agents]]

## Official sources

- [orders](https://shopify.dev/docs/apps/build/orders-fulfillment) · [[90-Sources/orders]]
- [fulfillment](https://shopify.dev/docs/apps/build/orders-fulfillment/order-management-apps) · [[90-Sources/fulfillment]]
- [refund-create](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/refundCreate) · [[90-Sources/refund-create]]
- [protected-data](https://shopify.dev/docs/apps/launch/protected-customer-data) · [[90-Sources/protected-data]]
- [agent-orders](https://shopify.dev/docs/agents/orders/order-mcp) · [[90-Sources/agent-orders]]
- [customer-api](https://shopify.dev/docs/api/customer/2026-10) · [[90-Sources/customer-api]]
