---
title: "Repository code map"
type: "repository"
updated: "2026-11-07"
status: "guidance"
summary: "Entry points, ownership, and shared package boundaries for targeted agent navigation."
sources: []
repo_paths: ["apps/storefront/server.ts", "apps/storefront/app/root.tsx", "apps/storefront/app/routes.ts", "apps/storefront/app/routes/sections.tsx", "apps/storefront/app/components/sections/index.ts", "apps/storefront/app/lib/checkout.ts", "apps/storefront/app/lib/auth.ts", "apps/admin/app/shopify.server.ts", "apps/admin/prisma/schema.prisma", "apps/admin/scripts/typegen-functions.mjs", "packages/commerce/src/index.ts", "packages/commerce-core/src/index.ts", "packages/components/src/index.ts", "packages/design-tokens/src/index.ts"]
tags: ["shopify", "repository"]
api_versions: []
---

# Repository code map

## Storefront request and UI paths

`apps/storefront/server.ts` normalizes the request, opens the cache, constructs `RouterContextProvider`, binds environment and `waitUntil`, and invokes React Router. `app/root.tsx` creates the request Storefront client and account context, serves Shopify handlers before page routing, commits sessions, checks Shopify redirects after 404, and applies response headers.

`app/routes.ts` registers home, product, collection list, collection detail, cart, search, account, design-system, sections, and catchall routes. The catchall supports platform routing; it is not a reason to suppress real 404s. Data lives in route loaders or `app/lib`, while `app/components` owns reusable UI. `app/components/sections` composes parameter-driven page sections; `/sections` is a `noindex` live gallery.

| Concern | Existing owner | Preserve |
|---|---|---|
| Store/environment/mock mode | `app/lib/shop.ts`, `env.ts` | worker bindings; no private token serialization |
| Request client | `app/lib/storefront.ts` | per-request context and trusted buyer IP |
| Cart | `lib/cart-handlers.ts`, `lib/cart.ts`, `CartDrawer.tsx` | framework handlers and progressive forms |
| Product selection | `lib/product.ts`, `routes/product.tsx` | URL options, variant availability, provider state |
| Collection/search state | `lib/collection.ts`, `lib/search.ts`, `CollectionBrowse.tsx` | filter/sort URL semantics and cursor resets |
| Accounts | `lib/customer-account.ts`, `lib/session.ts`, `lib/auth.ts`, `routes/account.tsx` | OAuth handlers, writable session, no shared buyer state |
| Checkout readiness | `lib/checkout.ts` | server-provided checkout URL; never invent payment success |
| Commerce rules | `packages/commerce-core/src` | pure parameterized money/variant/cart/auth/SEO logic |
| Page sections | `app/components/sections` | slots and props carry content; no fetching inside sections |
| Brand/layout metadata | `lib/root-layout.ts`, `lib/storefront-shop.ts` | one normalized shop identity |
| Browser events | `components/AnalyticsTrackers.tsx` | confirmed cart events and single page-event path |
| Web styling | `app/tokens.css`, `app/app.css` | existing semantic tokens and reduced-motion rules |

## Admin and extension paths

`apps/admin/app/shopify.server.ts` exports configured authentication/session helpers. `app/routes/app.tsx` authenticates the embedded app and preserves Shopify boundary headers. Individual server loaders/actions must authenticate their own protected operations. `prisma/schema.prisma` currently stores sessions in SQLite. Webhook routes use `authenticate.webhook`.

Extension configuration is in each `apps/admin/extensions/<handle>/shopify.extension.toml`. The four Function directories also contain input GraphQL, a local schema, generated types/build output, and fixture tests. `apps/admin/scripts/typegen-functions.mjs` participates in admin typechecking.

## Shared packages

`packages/commerce` is a framework-free public Storefront client used by native code; it is not the storefront SSR client. `packages/commerce-core` owns framework-free commerce rules (money, variants, filters, cart, checkout, auth, pagination, search, recommendations, SEO, validation) and performs no I/O. `packages/components` is the shared React UI package: tokenized primitives, layouts and patterns consumed by the storefront showcase and available to other React web surfaces; it contains no commerce or server logic. `packages/ai` declares policy only. `packages/ucp` fetches discovery only. `packages/design-tokens` exports a JSON object but is not automatically wired into CSS or native styles. `packages/checkout-kit-protocol` is a local dependency shim, not an independently implemented commerce protocol.

Keep server adapters inside their app runtime. Do not import Prisma or Node HTTP into Oxygen, and do not import server helpers into the mobile bundle. Read [[02-Architecture/Runtime Boundaries]] before moving code between packages.

## Related notes

[[02-Architecture/Runtime Boundaries]] · [[03-Storefront/Request Lifecycle]] · [[04-Admin/Embedded App and App Bridge]]

## Repository evidence

- [apps/storefront/server.ts](../../apps/storefront/server.ts)
- [apps/storefront/app/root.tsx](../../apps/storefront/app/root.tsx)
- [apps/storefront/app/routes.ts](../../apps/storefront/app/routes.ts)
- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/prisma/schema.prisma](../../apps/admin/prisma/schema.prisma)
- [apps/admin/scripts/typegen-functions.mjs](../../apps/admin/scripts/typegen-functions.mjs)
- [packages/commerce/src/index.ts](../../packages/commerce/src/index.ts)
- [packages/design-tokens/src/index.ts](../../packages/design-tokens/src/index.ts)
