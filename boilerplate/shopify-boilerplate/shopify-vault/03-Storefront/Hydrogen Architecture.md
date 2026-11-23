---
title: "Hydrogen 2026-10 architecture"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use the current core/react entry points and preserve template-owned commerce behavior."
sources: ["hydrogen-overview", "hydrogen-api", "hydrogen-migrate"]
repo_paths: ["apps/storefront/package.json", "apps/storefront/app/root.tsx", "apps/storefront/app/lib/cart.ts", "apps/storefront/app/lib/product.ts"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Hydrogen 2026-10 architecture

This storefront runs Hydrogen **2026.10.2**, whose documentation separates framework routing/rendering from commerce primitives. `@shopify/hydrogen` supplies clients, GraphQL documents, request context, handlers, route templates, stores, analytics, and money helpers. `@shopify/hydrogen/react` supplies React bindings such as `createCartComponents`, `createProductComponents`, `ShopifyScripts`, and `ShopPayButton`.

## Local composition

- React Router handles SSR, route configuration, middleware, loaders, metadata, navigation, and error boundaries.
- `createShopifyRequestContext` carries the buyer request, market, tracking/cookie information, and trusted buyer IP.
- `createStorefrontClient` is created for each incoming buyer request. Its private type is used only in server code; mock mode uses a tokenless public client.
- Handler groups restore platform routes such as cart and checkout before normal route matching; redirects run after actual 404s.
- React providers/forms expose commerce state to components, including optimistic cart and variant-selection state.
- Shopify remains the calculation/authorization authority behind Storefront, Customer Account, and checkout APIs.

## Compatibility rule

Older Hydrogen tutorials can use different helpers and imports. Before copying a `CartForm`, context factory, `useOptimisticCart`, customer client, analytics provider, or loader pattern, check whether it belongs to the local SDK generation. Prefer the current files' `create*Components`, request-context, and handler-group conventions. A similarly named package does not guarantee a compatible method signature.

## Change strategy

For a UI task, reuse data contracts, providers, handlers, token names, and URL behavior. For a data task, modify the owning `gql` document and validate its inferred results. For a request/session task, trace the complete response path, including handler early returns, session commits, redirect responses, and response headers.

Use [[03-Storefront/Mock and Real Stores]] to understand why a fresh checkout may show sample products. Use [[03-Storefront/GraphQL and Error Handling]] before adding Storefront requests. Keep exact schema examples in source references rather than copying many brittle snippets across notes.

## Related notes

[[03-Storefront/Request Lifecycle]] · [[03-Storefront/GraphQL and Error Handling]] · [[03-Storefront/Mock and Real Stores]]

## Official sources

- [hydrogen-overview](https://shopify.dev/docs/storefronts/hydrogen) · [[90-Sources/hydrogen-overview]]
- [hydrogen-api](https://shopify.dev/docs/api/hydrogen/2026-10) · [[90-Sources/hydrogen-api]]
- [hydrogen-migrate](https://shopify.dev/docs/storefronts/hydrogen/migrate) · [[90-Sources/hydrogen-migrate]]

## Repository evidence

- [apps/storefront/package.json](../../apps/storefront/package.json)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [apps/storefront/app/lib/cart.ts](../../apps/storefront/app/lib/cart.ts)
- [apps/storefront/app/lib/product.ts](../../apps/storefront/app/lib/product.ts)
