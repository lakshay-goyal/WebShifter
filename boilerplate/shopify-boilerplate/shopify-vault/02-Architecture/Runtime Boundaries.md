---
title: "Runtime and package boundaries"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Node, Oxygen, browser, extension, native, and Function runtimes have different capabilities."
sources: ["hydrogen-deploy", "oxygen", "pixels", "functions"]
repo_paths: ["apps/storefront/server.ts", "apps/storefront/app/lib/storefront.ts", "apps/agent-service/src/server.ts", "packages/commerce/src/index.ts"]
tags: ["shopify", "architecture"]
api_versions: []
---

# Runtime and package boundaries

| Runtime | Allowed building blocks | Boundary to preserve |
|---|---|---|
| Oxygen worker SSR | `Request`, `Response`, `fetch`, Web Crypto, cache bindings, execution-context `waitUntil` | No assumed local filesystem, Node server, Prisma process, or persistent memory |
| Admin backend | Node adapter, server environment, Prisma/session storage, background integrations | No private token in loader/UI payload |
| Browser React | Public data, DOM, client state, forms, consent-aware analytics | No Admin/private Storefront/model credentials |
| Expo / React Native | Public Storefront client, native modules, OS secure storage, Checkout Kit | Bundled environment values are inspectable; native changes require rebuild |
| UI extension | Target-provided APIs/globals and surface components | Host DOM and CSS are not arbitrary app capabilities |
| Strict web pixel | Sandboxed worker and Web Pixels APIs | No top-window DOM, uncontrolled cookie access, or full browser assumptions |
| Shopify Function | Compiled Wasm and target input/output schema | Not a normal Node service; bounded compute and target-specific network features |
| Local AI shell | Node HTTP on loopback | Health response is not secure deployed agent infrastructure |

## Request-scoped versus shareable

In `server.ts`, a cache handle can be platform-backed, while router context is new for each request. In storefront middleware, create buyer-aware clients and mutable session managers once per request and pass them through context. Immutable documents, route templates, stateless handler groups, and a supported customer-session refresh coordinator may be shared. Distinguish a factory from the buyer state it manages.

Caching a tenant-agnostic helper does not justify caching buyer data. A catalog cache key must include query, variables, domain, market, and any catalog/customer context that affects the result. Personalized account/cart data needs private/no-store behavior. Do not import server-only dependencies through a shared package's public entry point.

## Packaging choices

Keep `packages/commerce` framework-free for native/public clients. Use app-local Hydrogen clients for SSR semantics instead of replacing them with that minimal fetch wrapper. Share schemas, pure formatting logic, and semantic token definitions where useful; keep UI rendering, session storage, environment access, and platform adapters in the owning app.

Before moving code, check imports transitively, not just the file's direct API use. A utility that imports Node `fs` through another package is still incompatible with a worker bundle. Validate the actual production build for the affected runtime.

## Related notes

[[02-Architecture/Caching and Consistency]] · [[03-Storefront/Mobile and Checkout Kit]] · [[05-Extensions/Functions Architecture]]

## Official sources

- [hydrogen-deploy](https://shopify.dev/docs/storefronts/hydrogen/deploy) · [[90-Sources/hydrogen-deploy]]
- [oxygen](https://shopify.dev/docs/storefronts/headless/hydrogen/deployments/oxygen-runtime) · [[90-Sources/oxygen]]
- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]

## Repository evidence

- [apps/storefront/server.ts](../../apps/storefront/server.ts)
- [apps/storefront/app/lib/storefront.ts](../../apps/storefront/app/lib/storefront.ts)
- [apps/agent-service/src/server.ts](../../apps/agent-service/src/server.ts)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)
