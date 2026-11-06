---
title: "Repository and service performance plan"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Prioritize measured bottlenecks in data fetching, images, cache policy, jobs, and extension execution."
sources: ["hydrogen-cache", "hydrogen-data", "hydrogen-production", "admin-rate-limits", "bulk-queries", "extension-performance", "sidekick-data-guide", "checkout-kit-preload"]
repo_paths: ["apps/storefront/server.ts", "apps/storefront/app/lib/storefront.ts", "apps/storefront/app/components/ProductCard.tsx", "turbo.json", "apps/mobile/App.tsx"]
tags: ["shopify", "operations"]
api_versions: []
---

# Repository and service performance plan

## Measure before optimizing

Capture user-visible latency, API latency/error rate, query cost, request/payload count, image bytes, browser bundle size, Core Web Vitals, cache hit/stale behavior, job backlog/retry rate, and extension latency. Separate mock-shop measurements from real merchant behavior. Set explicit budgets against a measured baseline.

## Prioritized repo opportunities

1. **Correctness foundation:** complete market directives and buyer identity wiring before caching personalized prices or claiming optimized checkout.
2. **Public query caching:** the repo passes cache/waitUntil but current queries do not select per-query strategies. Current Hydrogen docs say a cache handle alone caches nothing. Add deliberate catalog cache policies with correct dimensions; never cache account/cart results globally.
3. **Image transfer:** add responsive Shopify image sizing/source sets where useful, preserve aspect ratio, and prioritize only actual LCP media. Existing raw image URLs can send unnecessary bytes.
4. **Query shape:** reuse card fragments, page connection sizes, and typed documents. Avoid nested unbounded fields/N+1, and parallelize independent loader work. Keep primary product data useful when secondary recommendations fail.
5. **Backend throughput:** per-shop Admin cost budgeting, bounded concurrency, bulk jobs for large work, durable event ingestion, and periodic reconciliation.
6. **Extension speed:** trim dependencies/bundles, use provided APIs, avoid repeat reactive mutations, and keep external/AI work out of latency-sensitive checkout paths. Sidekick data tools have strict responsiveness/output expectations.
7. **Native responsiveness:** virtualized lists, cancellable requests, bounded images, explicit busy/error lifecycle, safe preloading, and native rebuild/device measurement.
8. **Workspace builds:** inspect Turbo invalidation/outputs and runtime-specific builds. Current build/test caching is disabled; enable only after defining deterministic inputs and secret/environment behavior.

## Guardrails

Do not improve a score by dropping error handling, hiding content, caching buyer-specific data publicly, computing fake totals, or bypassing consent. Cache strategy, cancellation, batching, and deferred data must preserve authoritative commerce and accessibility.

## Evidence

For each optimization, record baseline, changed files/policy, conditions, before/after metrics, correctness checks, and rollback. One fast local build is not proof that checkout, real catalog, mobile networks, or background integrations improved. Recheck after adding analytics/vendor scripts and merchant apps.

## Related notes

[[03-Storefront/Media and Performance]] · [[02-Architecture/Caching and Consistency]] · [[04-Admin/Rate Limits and Bulk Operations]]

## Official sources

- [hydrogen-cache](https://shopify.dev/docs/storefronts/hydrogen/data-fetching/caching) · [[90-Sources/hydrogen-cache]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
- [hydrogen-production](https://shopify.dev/docs/storefronts/hydrogen/production-checklist) · [[90-Sources/hydrogen-production]]
- [admin-rate-limits](https://shopify.dev/docs/apps/build/apis/graphql-admin/rate-limits) · [[90-Sources/admin-rate-limits]]
- [bulk-queries](https://shopify.dev/docs/api/usage/bulk-operations/queries) · [[90-Sources/bulk-queries]]
- [extension-performance](https://shopify.dev/docs/apps/build/app-extensions/optimize-bundle-size) · [[90-Sources/extension-performance]]
- [sidekick-data-guide](https://shopify.dev/docs/apps/build/sidekick/build-app-data) · [[90-Sources/sidekick-data-guide]]
- [checkout-kit-preload](https://shopify.dev/docs/storefronts/mobile/checkout-kit/preloading) · [[90-Sources/checkout-kit-preload]]

## Repository evidence

- [apps/storefront/server.ts](../../apps/storefront/server.ts)
- [apps/storefront/app/lib/storefront.ts](../../apps/storefront/app/lib/storefront.ts)
- [apps/storefront/app/components/ProductCard.tsx](../../apps/storefront/app/components/ProductCard.tsx)
- [turbo.json](../../turbo.json)
- [apps/mobile/App.tsx](../../apps/mobile/App.tsx)
