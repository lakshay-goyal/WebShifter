---
title: "Query the Storefront API"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Query the Storefront API; consult linked topic notes for repository-specific synthesis."
sources: ["hydrogen-data"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Query the Storefront API

## Relevance and provenance

Official reference for Query the Storefront API; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `hydrogen-data`
- Requested official URL: [https://shopify.dev/docs/storefronts/hydrogen/data-fetching](https://shopify.dev/docs/storefronts/hydrogen/data-fetching)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/hydrogen/data-fetching](https://shopify.dev/docs/storefronts/hydrogen/data-fetching)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/hydrogen/data-fetching.md](https://shopify.dev/docs/storefronts/hydrogen/data-fetching.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 15396; SHA-256: `7d9c29a9c5dc950b6a9fb6378b2485cfd2ae611a8d24f3b8ed2e09e9d7c4268e`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/hydrogen-data-7d9c29a9c5dc.md)

## Source outline

- Query the Storefront API
- How it works
- Requirements
- Step 1: Choose a client type
- Use mock.​shop during development
- Step 2: Create a client
- Create a request-scoped Storefront API client
- Create a client for catalog reads
- Module-scoped catalog client
- Step 3: Pass a trusted buyer IP
- Read the buyer IP
- Step 4: Query data
- Query a product
- Render the product
- lib/render-product.ts
- Step 5: Localize queries
- Step 6: Handle errors
- Step 7: Test your client
- Mock the Storefront API
- Next steps

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]
