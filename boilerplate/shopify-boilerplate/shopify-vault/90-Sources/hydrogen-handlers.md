---
title: "Wire Hydrogen request handlers"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Wire Hydrogen request handlers; consult linked topic notes for repository-specific synthesis."
sources: ["hydrogen-handlers"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Wire Hydrogen request handlers

## Relevance and provenance

Official reference for Wire Hydrogen request handlers; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `hydrogen-handlers`
- Requested official URL: [https://shopify.dev/docs/storefronts/hydrogen/request-handlers](https://shopify.dev/docs/storefronts/hydrogen/request-handlers)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/hydrogen/request-handlers](https://shopify.dev/docs/storefronts/hydrogen/request-handlers)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/hydrogen/request-handlers.md](https://shopify.dev/docs/storefronts/hydrogen/request-handlers.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 33060; SHA-256: `f8f15717de5995a152d944a7bfcc2adca723bae556becea520772125e8fc60a6`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/hydrogen-handlers-f8f15717de59.md)

## Source outline

- Wire Hydrogen request handlers
- How it works
- Routes Hydrogen handles
- Requirements
- Step 1: Create a session manager
- In-memory session manager
- Step 2: Run Shopify routes before your router
- Shopify request handler
- Step 3: Check for redirects after a 404
- Splat route
- Register the splat route
- Check for Shopify redirects after a 404
- Step 4: Register handler groups
- Step 5: Apply response headers
- Step 6: Verify your wiring
- Framework wiring
- Turn on middleware
- Request entry point
- app/lib/context.ts
- Page data loader
- Root layout
- Request-scoped client
- app/layout.tsx
- Client components
- Additional sections remain in the raw snapshot (27 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [hydrogen-handlers](https://shopify.dev/docs/storefronts/hydrogen/request-handlers) · [[90-Sources/hydrogen-handlers]]
