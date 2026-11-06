---
title: "Caching and commerce consistency"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Cache public reads deliberately while preserving market, buyer, and mutation correctness."
sources: ["hydrogen-cache", "hydrogen-data", "hydrogen-handlers", "hydrogen-cart", "idempotency"]
repo_paths: ["apps/storefront/server.ts", "apps/storefront/app/lib/storefront.ts", "apps/storefront/app/root.tsx"]
tags: ["shopify", "architecture"]
api_versions: []
---

# Caching and commerce consistency

## Cache by data class

| Data | Policy to design | Why |
|---|---|---|
| Public catalog/content | Short/stale-while-revalidate window with explicit dimensions | High reuse, but price/publication/inventory may change |
| Navigation/brand | Longer if merchant freshness permits | Useful across pages; domain/locale still matter |
| Market/catalog pricing | Vary by all market/catalog inputs | A globally cached price can leak the wrong offer |
| Customer profile/orders | Private/no-store unless isolated cache is explicitly designed | Customer-specific data and access rights |
| Cart/checkout/mutations | No shared cache; use returned Shopify state | Buyer secrets and authoritative totals |
| External API reads | Bounded TTL plus versioned tenant/destination key | Avoid stale credentials, mixing tenants, and indefinite errors |
| UCP business profile | Follow protocol/documented caching and revalidate | Discovery content may change; approval is never cached from discovery |

## Hydrogen baseline

The repo opens `hydrogen-v1` and passes `cache` plus `waitUntil` into the Storefront client. That plumbing permits platform caching; it does not prove every query has the right cache policy. Read current Hydrogen cache options and installed types before adding configuration. Current Hydrogen docs say a query is cached only with a per-query strategy; a cache handle alone caches nothing, and mutations are never cached. The current queries do not select strategies. Personalized Storefront queries must remain uncached; the client does not support a private cache mode. The platform's cache-safety response headers and Shopify cookies must survive middleware.

A cache key includes the document, variables, API/store identity, market/language/country, and any buyer/catalog input that changes output. Never put tokens or complete cart IDs into logs while debugging keys. A module-scoped public catalog client is a separate optimization from a request-scoped buyer client; the latter must retain trusted headers and session isolation.

## Mutation consistency

After an update, use returned objects and identifiers, invalidate/refetch affected projections, and preserve errors. An optimistic quantity can improve responsiveness; an optimistic final total or order-paid flag cannot become truth. Cart rule results, selling plans, shipping, taxes, duties, and discounts can alter totals on the server.

For external sync, combine TTLs with event-driven invalidation and periodic reconciliation. Webhook delivery is not guaranteed to be immediate, and a public cache may briefly show stale availability. The cart/checkout response must handle unavailability gracefully. Use idempotency only where the exact mutation/API supports it; do not assume arbitrary retries are safe.

Measure cache hits, origin latency, stale windows, and user-visible price/availability corrections before increasing TTL. Faster wrong commerce data is a regression.

## Related notes

[[08-Operations/Performance Plan]] · [[03-Storefront/Cart and Checkout]] · [[04-Admin/Events and Webhooks]]

## Official sources

- [hydrogen-cache](https://shopify.dev/docs/storefronts/hydrogen/data-fetching/caching) · [[90-Sources/hydrogen-cache]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-handlers](https://shopify.dev/docs/storefronts/hydrogen/request-handlers) · [[90-Sources/hydrogen-handlers]]
- [hydrogen-cart](https://shopify.dev/docs/storefronts/hydrogen/cart) · [[90-Sources/hydrogen-cart]]
- [idempotency](https://shopify.dev/docs/api/usage/idempotent-requests) · [[90-Sources/idempotency]]

## Repository evidence

- [apps/storefront/server.ts](../../apps/storefront/server.ts)
- [apps/storefront/app/lib/storefront.ts](../../apps/storefront/app/lib/storefront.ts)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
