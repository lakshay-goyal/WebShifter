---
title: "Add analytics and consent"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Add analytics and consent; consult linked topic notes for repository-specific synthesis."
sources: ["hydrogen-analytics"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Add analytics and consent

## Relevance and provenance

Official reference for Add analytics and consent; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `hydrogen-analytics`
- Requested official URL: [https://shopify.dev/docs/storefronts/hydrogen/analytics](https://shopify.dev/docs/storefronts/hydrogen/analytics)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/hydrogen/analytics](https://shopify.dev/docs/storefronts/hydrogen/analytics)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/hydrogen/analytics.md](https://shopify.dev/docs/storefronts/hydrogen/analytics.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 24228; SHA-256: `186764c9b52d4238e622cae4d1b977852a2a725c7a968fff40ef064eca2ff033`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/hydrogen-analytics-186764c9b52d.md)

## Source outline

- Add analytics and consent
- How it works
- Requirements
- Step 1: Render `ShopifyScripts`
- Render ShopifyScripts
- lib/shopify-scripts.ts
- Shop config
- Step 2: Publish page and resource events
- Analytics helper
- Publish page views
- Page view tracker
- lib/page-views.ts
- Publish resource views
- Resource view trackers
- lib/view-events.ts
- Step 3: Track cart changes
- Cart analytics tracker
- lib/cart-analytics.ts
- Step 4: Add analytics destinations
- Console destination
- Step 5: Handle consent
- Connect a custom banner
- Custom consent banner
- Step 6: Verify analytics
- Additional sections remain in the raw snapshot (25 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [hydrogen-analytics](https://shopify.dev/docs/storefronts/hydrogen/analytics) · [[90-Sources/hydrogen-analytics]]
