---
title: "Commerce core and storefront sections"
type: "repository"
updated: "2026-11-07"
status: "guidance"
summary: "Framework-free commerce rules plus parameter-driven storefront sections that client builds can reuse."
sources: []
repo_paths: ["packages/commerce-core/src/index.ts", "apps/storefront/app/lib/checkout.ts", "apps/storefront/app/lib/auth.ts", "apps/storefront/app/lib/money.ts", "apps/storefront/app/lib/recently-viewed.ts", "apps/storefront/app/lib/wishlist.ts", "apps/storefront/app/components/sections/index.ts", "apps/storefront/app/routes/sections.tsx", "apps/storefront/app/routes/home.tsx", "apps/storefront/app/routes/collection.tsx", "packages/components/src/patterns/site-footer.tsx"]
tags: ["shopify", "repository", "storefront"]
api_versions: []
---

# Commerce core and storefront sections

## What exists

`packages/commerce-core` (`@agency/commerce-core`) is a zero-dependency, framework-free rules package. It performs no network, storage or Shopify SDK access, so it can run in Oxygen, the browser, Expo and server jobs. Modules cover money, variants, filters, cart line operations, checkout URLs/readiness, safe auth redirects, pagination, search ranking, recommendations, SEO JSON-LD, and form validation. Every locale, currency, threshold, limit, label and route is a caller-supplied parameter.

`apps/storefront/app/components/sections` composes those rules and `@agency/components` primitives into page sections: hero, promo banner, product grid, collection grid, PDP layout, product gallery, product accordions, product reviews, collection filter shell, breadcrumbs, FAQ, newsletter, footer, recently viewed, wishlist, cart summary, free-shipping progress, value props, testimonials, rich text, and trust badges. `.tsx` sections render props/slots only; they do not fetch or mutate commerce state.

## Integration points

- `app/lib/money.ts` is now a thin adapter over the shared money rules.
- `app/lib/checkout.ts` derives item count, subtotal, total, checkout href, readiness issues and free-shipping progress from a normalized cart.
- `app/lib/auth.ts` centralizes the customer-session state machine and safe login redirects; `routes/account.tsx` consumes it.
- `app/lib/recently-viewed.ts` and `app/lib/wishlist.ts` provide storage-backed client hooks with configurable keys and limits.
- `PUBLIC_FREE_SHIPPING_THRESHOLD` (optional) feeds root loader data and the cart drawer/page progress UI.
- Home now uses `HeroSection`, `ProductGridSection` and `CollectionGridSection`; the collection route uses `FilterSection`; the product route records recently viewed handles.
- `/sections` is a `noindex` live gallery that renders the sections from the connected catalog.
- `SiteFooter` gained an optional caller-owned `paymentMethods` slot so `FooterSection` can show only merchant-reported methods.

## Boundaries

- Section content belongs to the route loader or CMS. Do not hard-code a client's routes, copy, currency or policy in a section.
- Sections never calculate authoritative prices or totals. Display Storefront-returned values; cart helpers only derive display/readiness state.
- The local wishlist/recently-viewed storage is not account-synced. A client needing cross-device persistence must connect a customer-account or external API.
- Checkout helpers append parameters to a server-returned checkout URL; they do not create orders or assert payment success.
- `packages/commerce-core` is not a Storefront client. Keep network and token handling in `packages/commerce` or the app runtime.

## Verification

- `bun run typecheck` passed across the workspace.
- `bun run test` passed, including 26 `commerce-core` tests.
- `bun run --cwd apps/storefront build` passed.
- Manual storefront verification (`/sections`, real cart add/update/checkout, account OAuth, mobile breakpoints) was not performed in this change.

## Related notes

[[01-Repository/Shared Component Package]] · [[03-Storefront/UI and Design Consistency]] · [[03-Storefront/Cart and Checkout]] · [[03-Storefront/Customer Accounts]] · [[03-Storefront/Products and Variants]] · [[03-Storefront/Collections and Search]] · [[02-Architecture/Runtime Boundaries]]

## Repository evidence

- [packages/commerce-core/src/index.ts](../../packages/commerce-core/src/index.ts)
- [apps/storefront/app/components/sections/index.ts](../../apps/storefront/app/components/sections/index.ts)
- [apps/storefront/app/routes/sections.tsx](../../apps/storefront/app/routes/sections.tsx)
- [apps/storefront/app/lib/checkout.ts](../../apps/storefront/app/lib/checkout.ts)
- [apps/storefront/app/lib/auth.ts](../../apps/storefront/app/lib/auth.ts)
- [apps/storefront/app/components/sections/README.md](../../apps/storefront/app/components/sections/README.md)
