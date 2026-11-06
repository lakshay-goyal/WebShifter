---
title: "Content, menus, and custom merchandising"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Use Shopify content models and existing shop normalization instead of hardcoded client identity."
sources: ["storefront-menu", "storefront-pages", "metafields", "metaobjects", "custom-data"]
repo_paths: ["apps/storefront/app/lib/root-layout.ts", "apps/storefront/app/lib/storefront-shop.ts", "apps/storefront/app/components/Header.tsx", "apps/storefront/app/components/Footer.tsx", "apps/storefront/app/routes/product.tsx"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Content, menus, and custom merchandising

`loadRootLayout` reads shop identity, brand logo, payment settings, and localization. `normalizeStorefrontShop` prepares shared layout data; header/footer and route title helpers use that result. Preserve this single normalized path for merchant identity rather than hardcoding a client name or independently querying the shop in each component.

## Choose a content model

| Need | Shopify model | Notes |
|---|---|---|
| Page copy or policy destination | Page/policy resource or chosen CMS | Use canonical handles/URLs and publication access |
| Merchant-managed menu | Menu query | Preserve hierarchy, external/internal destinations, market prefixes |
| Product-specific facts | Typed product/variant metafields | Definition, validation, ownership, and Storefront access required |
| Reusable size guide/editorial block | Metaobject with references | Stable definition and entry schema; handle missing/unpublished entries |
| Collections/merchandising groups | Collection and publication | Avoid assuming a collection title/handle exists for every client |
| Large editorial workflow | Client-selected CMS integration | Explicit owner/sync model; no preinstalled CMS exists here |

The current template does not commit metafield/metaobject definition scripts or a complete menu/page integration. A Shopify capability in the docs is a future implementation option, not a feature already provided by the starter.

## Rendering and safety

Render structured content with consistent semantic tokens and accessibility. If rendering HTML such as product `descriptionHtml`, keep the provenance/sanitization boundary explicit; do not render arbitrary model/tool/user HTML in the same path. Validate link protocols and external destinations. Avoid secrets, internal IDs, or private customer facts in public custom data.

Handle absent logos, empty menus, missing translations, unpublished content, broken references, unavailable payment settings, and long text. A payment icon derived from returned settings should not imply a gateway has been activated for every market.

## Agent workflow

First inspect the current root query and helpers. Add a typed content contract, Shopify definitions and Storefront-readable access where appropriate, a loader query, then component states. Keep editorial strings and client sample data out of global boilerplate defaults unless intentionally generic. Verify merchant edit → storefront update, including caching and localization.

## Related notes

[[04-Admin/Metafields and Metaobjects]] · [[03-Storefront/UI and Design Consistency]] · [[03-Storefront/SEO and Discoverability]]

## Official sources

- [storefront-menu](https://shopify.dev/docs/api/storefront/2026-10/queries/menu) · [[90-Sources/storefront-menu]]
- [storefront-pages](https://shopify.dev/docs/api/storefront/2026-10/objects/Page) · [[90-Sources/storefront-pages]]
- [metafields](https://shopify.dev/docs/apps/build/custom-data/metafields) · [[90-Sources/metafields]]
- [metaobjects](https://shopify.dev/docs/apps/build/custom-data/metaobjects) · [[90-Sources/metaobjects]]
- [custom-data](https://shopify.dev/docs/apps/build/custom-data) · [[90-Sources/custom-data]]

## Repository evidence

- [apps/storefront/app/lib/root-layout.ts](../../apps/storefront/app/lib/root-layout.ts)
- [apps/storefront/app/lib/storefront-shop.ts](../../apps/storefront/app/lib/storefront-shop.ts)
- [apps/storefront/app/components/Header.tsx](../../apps/storefront/app/components/Header.tsx)
- [apps/storefront/app/components/Footer.tsx](../../apps/storefront/app/components/Footer.tsx)
- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
