---
title: "Media and storefront performance"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Improve real image transfer and rendering costs without weakening commerce correctness."
sources: ["storefront-image", "hydrogen-products", "hydrogen-cache", "hydrogen-production"]
repo_paths: ["apps/storefront/app/components/ProductCard.tsx", "apps/storefront/app/routes/product.tsx", "apps/storefront/app/components/HomeHero.tsx", "apps/storefront/app/app.css"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# Media and storefront performance

## Current opportunities

`ProductCard` requests image dimensions but renders basic `<img src>` elements without a responsive `srcset`/`sizes` strategy. It lazily loads nonpriority images and prioritizes only when requested. The product page prioritizes the first gallery image. Measure actual bytes, layout stability, and LCP before introducing a heavy media library.

## Image pipeline

Use Shopify-supported image URL transforms or current SDK utilities to request realistic widths/crops/format behavior. Generate responsive candidates and sizes matching grid/container breakpoints. Set dimensions or a stable aspect ratio to prevent layout shifts. A square card crop and a full product gallery have different requirements.

Give only the actual above-the-fold LCP image high/eager priority. Lazy-load below-the-fold images and optional hover imagery; preloading every card competes with the hero. Preserve descriptive alt text, decorative empty alt where appropriate, no-image fallback, high-density screens, and long-layout edge cases. Confirm transformed URLs use trusted Shopify media origins.

## Rendering and data

Keep reusable card fragments small. Avoid fetching full variant/media lists for list pages. Fetch independent server data concurrently; split genuinely noncritical data only when the framework/UX benefits and error boundaries remain clear. Cache public reads with market-aware keys; never improve speed by sharing cart/customer results.

Use system typography already defined by the template unless a brand task explicitly changes fonts. Reuse CSS transitions with reduced-motion support. Limit third-party scripts, oversized component dependencies, excessive revalidation, and event listeners that fire on every render.

## Measurement plan

Capture baseline mobile/desktop page size, image bytes, LCP, INP, CLS, server response time, API latency, and cache behavior. Test slow network/CPU and a real merchant catalog. Compare before/after on home, collection, PDP, cart, search, and account. Set budgets relative to the baseline and product goals rather than claiming a generic score guarantees conversion.

Check the actual production bundle for browser-only/server-only import leakage, ensure JavaScript-disabled commerce forms remain functional where supported, and verify that image or data-loading optimizations did not change selected variants or displayed prices.

## Related notes

[[08-Operations/Performance Plan]] · [[03-Storefront/Accessibility]] · [[02-Architecture/Caching and Consistency]]

## Official sources

- [storefront-image](https://shopify.dev/docs/api/storefront/2026-10/objects/Image) · [[90-Sources/storefront-image]]
- [hydrogen-products](https://shopify.dev/docs/storefronts/hydrogen/products) · [[90-Sources/hydrogen-products]]
- [hydrogen-cache](https://shopify.dev/docs/storefronts/hydrogen/data-fetching/caching) · [[90-Sources/hydrogen-cache]]
- [hydrogen-production](https://shopify.dev/docs/storefronts/hydrogen/production-checklist) · [[90-Sources/hydrogen-production]]

## Repository evidence

- [apps/storefront/app/components/ProductCard.tsx](../../apps/storefront/app/components/ProductCard.tsx)
- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
- [apps/storefront/app/components/HomeHero.tsx](../../apps/storefront/app/components/HomeHero.tsx)
- [apps/storefront/app/app.css](../../apps/storefront/app/app.css)
