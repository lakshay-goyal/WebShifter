---
title: "Storefront GraphQL and error handling"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Typed documents, exact versions, market directives, and honest commerce error states."
sources: ["storefront-api", "hydrogen-data", "hydrogen-types", "response-codes", "storefront-cart-create", "pagination"]
repo_paths: ["apps/storefront/app/components/ProductCard.tsx", "apps/storefront/app/lib/root-layout.ts", "packages/commerce/src/index.ts", "apps/mobile/App.tsx", "apps/storefront/package.json"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Storefront GraphQL and error handling

## Existing clients

Hydrogen uses `gql` documents, fragment composition, and `StorefrontApi.ResultOf` / `VariablesOf` inference. `ProductCard` exports a reusable fragment; route queries compose it. The shared native commerce package instead sends raw GraphQL strings through `fetch` and accepts a caller-supplied TypeScript result type. That generic parameter does not validate a response or prove its operation matches the schema.

Use the exact Storefront version and official reference before adding fields/arguments. Keep operation documents near the owning data boundary and reuse meaningful fragments. Request only fields actually used; do not retrieve every variant/image/relationship by default. Paginate connections instead of assuming the first page is exhaustive.

## Error layers

| Layer | Example | Required handling |
|---|---|---|
| Transport | Timeout, connection error, non-2xx | Safe retry policy for reads; distinguish offline/upstream failure |
| GraphQL | Invalid field, authorization, partial response errors | Inspect `errors`; decide whether partial data is acceptable |
| Mutation | `userErrors` for invalid line/discount/buyer input | Display actionable message, retain buyer intent, no success toast |
| Domain result | Null cart, unavailable variant, expired checkout | Validate returned object/state before proceeding |

The shared client throws on bad HTTP/top-level GraphQL errors; mutation callers still need to inspect userErrors and returned state. The native buy handler does that for cart creation. Some Hydrogen loaders currently check only missing data/resource and could treat certain failures as 404. Do not claim all error paths are already unified.

## Market and buyer context

Hydrogen can fill declared country/language variables from request context, but it does **not** add `@inContext` automatically. Product/collection/search queries currently omit it, while root layout declares it. Resolve this before promising localized catalog/prices. Never hand-convert returned money.

## Review and checks

Add only the scopes/access required for published buyer data. Keep private Storefront credentials in server bindings. Do not send full cart IDs, account tokens, or request headers to logs. Run `apps/storefront` typecheck, including `hydrogen gql check --fail-on-warn`, and the production build after query changes. For native/shared operations, add generated operation types when implementing expanded behavior and validate expected errors with a real test-store request.

## Related notes

[[03-Storefront/Money and Markets]] · [[04-Admin/GraphQL Admin API]] · [[08-Operations/Verification Matrix]]

## Official sources

- [storefront-api](https://shopify.dev/docs/api/storefront/2026-10) · [[90-Sources/storefront-api]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-types](https://shopify.dev/docs/storefronts/hydrogen/data-fetching/typed-queries) · [[90-Sources/hydrogen-types]]
- [response-codes](https://shopify.dev/docs/api/usage/response-codes) · [[90-Sources/response-codes]]
- [storefront-cart-create](https://shopify.dev/docs/api/storefront/2026-10/mutations/cartCreate) · [[90-Sources/storefront-cart-create]]
- [pagination](https://shopify.dev/docs/api/usage/pagination-graphql) · [[90-Sources/pagination]]

## Repository evidence

- [apps/storefront/app/components/ProductCard.tsx](../../apps/storefront/app/components/ProductCard.tsx)
- [apps/storefront/app/lib/root-layout.ts](../../apps/storefront/app/lib/root-layout.ts)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
- [apps/storefront/package.json](../../apps/storefront/package.json)
