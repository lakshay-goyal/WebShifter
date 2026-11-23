---
title: "Build collection and search pages"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Build collection and search pages; consult linked topic notes for repository-specific synthesis."
sources: ["hydrogen-collections"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Build collection and search pages

## Relevance and provenance

Official reference for Build collection and search pages; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `hydrogen-collections`
- Requested official URL: [https://shopify.dev/docs/storefronts/hydrogen/collections-search](https://shopify.dev/docs/storefronts/hydrogen/collections-search)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/hydrogen/collections-search](https://shopify.dev/docs/storefronts/hydrogen/collections-search)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/hydrogen/collections-search.md](https://shopify.dev/docs/storefronts/hydrogen/collections-search.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 52858; SHA-256: `010f277fc1eea625bc0987373bf03e43bcf5560ba18330154be0c7cc8d17d5e7`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/hydrogen-collections-010f277fc1ee.md)

## Source outline

- Build collection and search pages
- How it works
- Requirements
- Step 1: Query filtered products
- Collection query
- Load the collection
- Step 2: Sync browse state with the URL
- Collection router
- app/lib/collection-router.tsx
- Provide the collection state
- lib/collection-browser.ts
- Step 3: Build the filter and sort form
- Collection form
- lib/collection-content.ts
- Filter groups
- lib/filter-group.ts
- Sort options
- Sort select
- lib/sort-select.ts
- Step 4: Show active filters
- Filter labels
- Active filter chips
- lib/active-filters.ts
- Step 5: Paginate results
- Additional sections remain in the raw snapshot (36 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [hydrogen-collections](https://shopify.dev/docs/storefronts/hydrogen/collections-search) · [[90-Sources/hydrogen-collections]]
