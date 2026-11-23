---
title: "Collections, filters, search, and pagination"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use Shopify filter results and URL state consistently across collection and search UIs."
sources: ["hydrogen-collections", "storefront-search", "storefront-predictive", "pagination", "search-syntax"]
repo_paths: ["apps/storefront/app/lib/collection.ts", "apps/storefront/app/lib/collections.ts", "apps/storefront/app/lib/search.ts", "apps/storefront/app/components/CollectionBrowse.tsx", "apps/storefront/app/components/SearchDrawer.tsx", "apps/storefront/app/lib/predictive-search-handlers.ts"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Collections, filters, search, and pagination

The repo centralizes queries in `lib/collection.ts`, `lib/collections.ts`, and `lib/search.ts`; reusable browsing UI lives in `CollectionBrowse.tsx`. Current page sizes are 9 collection products, 12 collections, and 9 search products. These are local defaults, not Shopify platform limits.

## Browse state

Parse filters/sort through Hydrogen helpers, serialize them in the URL, and reset pagination when the query/filter/sort changes. Preserve unrelated valid state; do not let an old `after` cursor survive a new filter set. Use connection `pageInfo`, cursor pagination, and actual `hasNextPage` rather than inferring more pages from array length.

Use the filters and values Shopify returns, including labels, counts, input payloads, and swatches. Merchant Search & Discovery configuration and product data determine available facets. Do not hardcode a taxonomy of sizes/colors as if all catalogs share it. Render active filter chips and a clear-all action, with result counts and an empty-state path.

## Search semantics

Search and collection sort enums are different. The current search loader maps price sorting to `PRICE` and other cases to `RELEVANCE`; do not pass a collection-only enum into search. Empty search is represented as “not performed,” not a failed search. Search results can be unions, so preserve `__typename` narrowing.

Predictive search uses a registered handler group and shared request client. Keep request cancellation/debouncing and keyboard semantics. Use Hydrogen result URL helpers to preserve attribution parameters and any market path prefix. Do not fabricate links by dropping server result tracking data.

## Performance and consistency

Fetch page-sized results with small product-card fragments; do not load full product details for every card. Match market directives across collection, search, predictive requests, cart, and the document. Reuse URL state during back/forward and reload instead of maintaining disconnected component-only filters.

Verify no results, one page, multiple pages, removed filter values, unavailable products, long names, mobile drawer behavior, keyboard focus, and API error states. A stale/invalid cursor should have a recoverable response. Measure payload size before increasing page size.

## Related notes

[[03-Storefront/Money and Markets]] · [[03-Storefront/Accessibility]] · [[03-Storefront/GraphQL and Error Handling]]

## Official sources

- [hydrogen-collections](https://shopify.dev/docs/storefronts/hydrogen/collections-search) · [[90-Sources/hydrogen-collections]]
- [storefront-search](https://shopify.dev/docs/api/storefront/2026-10/queries/search) · [[90-Sources/storefront-search]]
- [storefront-predictive](https://shopify.dev/docs/api/storefront/2026-10/queries/predictiveSearch) · [[90-Sources/storefront-predictive]]
- [pagination](https://shopify.dev/docs/api/usage/pagination-graphql) · [[90-Sources/pagination]]
- [search-syntax](https://shopify.dev/docs/api/usage/search-syntax) · [[90-Sources/search-syntax]]

## Repository evidence

- [apps/storefront/app/lib/collection.ts](../../apps/storefront/app/lib/collection.ts)
- [apps/storefront/app/lib/collections.ts](../../apps/storefront/app/lib/collections.ts)
- [apps/storefront/app/lib/search.ts](../../apps/storefront/app/lib/search.ts)
- [apps/storefront/app/components/CollectionBrowse.tsx](../../apps/storefront/app/components/CollectionBrowse.tsx)
- [apps/storefront/app/components/SearchDrawer.tsx](../../apps/storefront/app/components/SearchDrawer.tsx)
- [apps/storefront/app/lib/predictive-search-handlers.ts](../../apps/storefront/app/lib/predictive-search-handlers.ts)
