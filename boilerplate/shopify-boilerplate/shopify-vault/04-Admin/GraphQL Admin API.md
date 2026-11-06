---
title: "GraphQL Admin API integration"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Server-authenticated merchant operations, exact schemas, error layers, and controlled writes."
sources: ["admin-api", "scopes", "gids", "search-syntax", "response-codes", "idempotency"]
repo_paths: ["apps/admin/app/shopify.server.ts", "apps/admin/app/routes/app._index.tsx", "apps/admin/shopify.app.toml"]
tags: ["shopify", "admin"]
api_versions: ["2026-10"]
---

# GraphQL Admin API integration

Use the GraphQL Admin API for merchant administration, distinct from buyer Storefront APIs. The local configured version is `2026-10`. Read the exact object/mutation schema and required scopes before changing an operation. New work should not default to the legacy REST Admin API when GraphQL supports the capability.

## Server operation path

1. Authenticate through the template helper and derive shop/merchant identity from verified context.
2. Parse and validate inputs, including resource IDs, quantities, money/currency, enums, and maximum list sizes.
3. Verify authorization and tenant ownership; request only needed scopes/fields.
4. Call `admin.graphql` using variables and the explicit schema contract.
5. Inspect transport status, top-level GraphQL `errors`, mutation `userErrors`, null results, and returned resource state.
6. Report only confirmed changes. Persist idempotency/audit state where the operation needs it.

A generic TypeScript assertion does not make a mutation valid. Generate operation types from the selected schema where appropriate; do not handwrite guessed input objects. GIDs are opaque. Search strings follow Shopify's search syntax, which is separate from GraphQL syntax.

## Writes

Start from the repo's current `read_products` scope and add writes only for an implemented feature with its required authorization. Sensitive writes—including payments/refunds—need authorized approval. For mutations whose docs support idempotency or compare-and-set, use the exact documented mechanism. Retrying any arbitrary mutation after a timeout can duplicate an effect; reconcile ambiguous results first.

Use input batching within API limits, cursor pagination for interactive reads, and bulk operations for large exports/imports. Store job progress per shop and avoid monopolizing one shop's calculated-cost bucket. Keep operation names, latency, sanitized error class, and request correlation available for debugging without recording secret payloads.

## Manual evidence

On a development/test store, verify expected mutation result, invalid input, permission denial, throttle recovery, absent resource, duplicate request, and actual merchant UI state. Product creation/discount activation/order updates must be evidenced by returned IDs and real resource status, not a success-looking page.

## Related notes

[[04-Admin/Rate Limits and Bulk Operations]] · [[06-Commerce/Payments and Refunds]] · [[08-Operations/Verification Matrix]]

## Official sources

- [admin-api](https://shopify.dev/docs/api/admin-graphql/2026-10) · [[90-Sources/admin-api]]
- [scopes](https://shopify.dev/docs/api/usage/access-scopes) · [[90-Sources/scopes]]
- [gids](https://shopify.dev/docs/api/usage/gids) · [[90-Sources/gids]]
- [search-syntax](https://shopify.dev/docs/api/usage/search-syntax) · [[90-Sources/search-syntax]]
- [response-codes](https://shopify.dev/docs/api/usage/response-codes) · [[90-Sources/response-codes]]
- [idempotency](https://shopify.dev/docs/api/usage/idempotent-requests) · [[90-Sources/idempotency]]

## Repository evidence

- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/app/routes/app._index.tsx](../../apps/admin/app/routes/app._index.tsx)
- [apps/admin/shopify.app.toml](../../apps/admin/shopify.app.toml)
