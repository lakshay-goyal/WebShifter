---
title: "Shopify service interaction map"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "System ownership and service composition across storefront, admin, mobile, extensions, and agents."
sources: ["api-overview", "apps-overview", "agents-overview", "functions", "events"]
repo_paths: []
tags: ["shopify", "architecture"]
api_versions: []
---

# Shopify service interaction map

## Ownership map

| Layer | Owns | Calls / depends on |
|---|---|---|
| Shopify merchant configuration | Catalog publication, inventory, Markets, payments, shipping, tax, discounts | Merchant settings, app-installed resources |
| Storefront web | Buyer browsing/UI, loaders, market resolution, sessions, analytics wiring | Storefront API; Customer Account API; hosted checkout |
| Native storefront | Native catalog/selection/cart UI and Checkout Kit presentation | Public Storefront API; buyer OAuth; hosted checkout |
| Embedded admin app | Merchant features, authenticated Admin API actions, app settings, background jobs | Verified Shopify sessions; database; Admin API |
| Functions | Bounded commerce logic at Shopify execution targets | Input query + configuration; emits schema-defined operations |
| UI extensions | UI within Shopify-owned surfaces | Target APIs/capabilities; authenticated app backend if needed |
| Events/webhooks + jobs | Change notification, ingestion, asynchronous sync/reconciliation | Shopify verification; tenant-scoped database and durable queue |
| AI service | Proposed tool orchestration and model calls | Verified user/merchant context; bounded tools and explicit approval |
| UCP / MCP | Discovery, negotiated buyer-agent tools | Business/platform profiles; authenticated protocol contracts |

## Buyer purchase path

Published product → Storefront query in buyer market → selected variant and optional selling plan → cart mutation → Shopify-confirmed cart/totals → checkout URL → Shopify-hosted checkout → authoritative order lifecycle. Browser UI, a native completion callback, or an AI-generated message must not become the ledger for payment/fulfillment.

Accounts and cart identity are separate integrations. Buyer OAuth provides Customer Account authorization; linking the account session to cart handlers is what makes checkout recognize that buyer. Webhook-driven fulfillment/CRM work starts after authoritative events and must tolerate delayed or duplicate notification.

## Merchant management path

Embedded UI → server loader/action authenticates merchant session → validates tenant, scope, resource, and intent → Admin GraphQL request → checks HTTP, GraphQL errors, mutation userErrors, and returned state → persists only required app data → durable side effects → observable result. Admin UI components do not receive private API tokens.

## Service composition examples

- **Personalized merchandising:** custom-data definitions + Storefront-read access + localized loader query + reusable product/card UI. Customer-specific recommendations additionally require a consented, private data path.
- **Shipping incentive:** a discount/delivery Function determines eligible operations; checkout UI explains the result; cart/checkout still returns authoritative totals; a Flow workflow may notify staff asynchronously.
- **CRM synchronization:** Events/webhook inbox + per-shop queue + idempotent destination writes + privacy deletion fan-out + reconciliation. Never make checkout wait for CRM.
- **AI shopping:** catalog reads + buyer-directed cart changes + checkout handoff + order retrieval under authorized identity. Sidekick merchant extensions use a different identity/surface than buyer UCP tools.

A capability belongs in the narrowest surface with the needed authority. Use Functions for supported synchronous rules, UI extensions for Shopify surface UI, backend jobs for external work, and Storefront APIs for buyer-facing reads/cart actions.

## Related notes

[[02-Architecture/Surface Selection]] · [[02-Architecture/Identity and Trust Boundaries]] · [[02-Architecture/Data Ownership]] · [[02-Architecture/Runtime Boundaries]]

## Official sources

- [api-overview](https://shopify.dev/docs/api) · [[90-Sources/api-overview]]
- [apps-overview](https://shopify.dev/docs/apps/build) · [[90-Sources/apps-overview]]
- [agents-overview](https://shopify.dev/docs/agents) · [[90-Sources/agents-overview]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]
