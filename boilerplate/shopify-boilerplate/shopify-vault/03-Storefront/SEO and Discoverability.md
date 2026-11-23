---
title: "SEO, structured data, and discoverability"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Make headless storefront indexing explicit and keep commerce metadata accurate."
sources: ["storefront-product", "storefront-pages", "hydrogen-handlers", "hydrogen-markets", "hydrogen-production"]
repo_paths: ["apps/storefront/app/routes/product.tsx", "apps/storefront/app/routes/search.tsx", "apps/storefront/app/routes/collection.tsx", "apps/storefront/app/routes.ts"]
tags: ["shopify", "storefront"]
api_versions: ["2026-10"]
---

# SEO, structured data, and discoverability

## Inspected state

Routes define metadata, and some search/collection views produce structured data. Product metadata currently uses a generic “Product” title/description derived from the shop name. No dedicated sitemap or robots route was found in the inspected route configuration. Treat SEO as partially implemented, not launch-complete.

## Per-page contract

Use merchant-authored SEO fields or deliberate fallbacks from real resource data. A product page needs a specific title/description, canonical URL, social image, and valid structured data reflecting the actual product/offer. Do not publish fabricated ratings, availability, reviews, or prices. Product identifiers and selected-variant URLs need a chosen canonical policy.

Collections, pagination, sort, filters, and search generate many URL states. Define which states should be indexable; avoid duplicate canonicals and infinite crawl spaces. Search pages often require an intentional indexing policy. Keep navigation links crawlable and preserve genuine 404/redirect status codes.

## Technical artifacts

Implement a sitemap appropriate for published products, collections, pages, blogs/articles if used, and market URLs. Implement robots policy deliberately; never use it as access control. Maintain merchant redirects after migrations, and ensure Shopify redirect handling remains reachable. Build market-aware canonical/hreflang and translated metadata together with actual localized queries.

Structured data must serialize safely into script context and come from authoritative returned fields. Reuse canonical host/market resolution and escape dangerous script delimiters when rendering JSON. A list page should not claim the detailed product schema of an individual offer it did not query.

## Verification

Inspect rendered server HTML, metadata, status codes, absolute URLs, sitemap entries, robots rules, pagination/filter/search variants, and a renamed product redirect. Validate structured data against appropriate current validators when implementing. Test missing/unpublished products and market-specific offers. Watch indexing and merchant feed consistency after release.

No SEO implementation or external indexing submission was performed during vault creation. Exact search-engine guidance and vendor feed contracts should be ingested separately when a client SEO project needs them.

## Related notes

[[03-Storefront/Money and Markets]] · [[03-Storefront/Content and Navigation]] · [[09-Playbooks/Launch a Client Store]]

## Official sources

- [storefront-product](https://shopify.dev/docs/api/storefront/2026-10/objects/Product) · [[90-Sources/storefront-product]]
- [storefront-pages](https://shopify.dev/docs/api/storefront/2026-10/objects/Page) · [[90-Sources/storefront-pages]]
- [hydrogen-handlers](https://shopify.dev/docs/storefronts/hydrogen/request-handlers) · [[90-Sources/hydrogen-handlers]]
- [hydrogen-markets](https://shopify.dev/docs/storefronts/hydrogen/markets) · [[90-Sources/hydrogen-markets]]
- [hydrogen-production](https://shopify.dev/docs/storefronts/hydrogen/production-checklist) · [[90-Sources/hydrogen-production]]

## Repository evidence

- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
- [apps/storefront/app/routes/search.tsx](../../apps/storefront/app/routes/search.tsx)
- [apps/storefront/app/routes/collection.tsx](../../apps/storefront/app/routes/collection.tsx)
- [apps/storefront/app/routes.ts](../../apps/storefront/app/routes.ts)
