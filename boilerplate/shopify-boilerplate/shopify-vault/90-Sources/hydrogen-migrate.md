---
title: "Migrate from legacy Hydrogen"
type: "source"
updated: "2026-11-06"
status: "outline-reviewed"
summary: "Official reference for Migrate from legacy Hydrogen; consult linked topic notes for repository-specific synthesis."
sources: ["hydrogen-migrate"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Migrate from legacy Hydrogen

## Relevance and provenance

Official reference for Migrate from legacy Hydrogen; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `hydrogen-migrate`
- Requested official URL: [https://shopify.dev/docs/storefronts/hydrogen/migrate](https://shopify.dev/docs/storefronts/hydrogen/migrate)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/hydrogen/migrate](https://shopify.dev/docs/storefronts/hydrogen/migrate)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/hydrogen/migrate.md](https://shopify.dev/docs/storefronts/hydrogen/migrate.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **outline-reviewed**
- Review scope: Document title, description, outline, and relevance triage. Open exact sections/schema before implementation.
- Immutable bytes: 39277; SHA-256: `3e72c018643d1848e61640fc859d9f56fa220837bbf446c8a6e0601293dcabc9`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/hydrogen-migrate-3e72c018643d.md)

## Source outline

- Migrate from legacy Hydrogen
- What you'll learn
- Requirements
- How the migration works
- Step 1: Check where your storefront starts
- Step 2: Update dependencies
- Terminal
- package.json
- Step 3: Update scripts
- .gitignore
- Step 4: Update your Vite config
- vite.config.ts
- Step 5: Add a React Router config
- react-router.config.ts
- Step 6: Wire Hydrogen into your app
- Create the environment context
- app/lib/env.ts
- Simplify the server entry
- env.d.ts
- server.ts
- Create the Storefront API client
- app/lib/storefront.ts
- Add route templates
- app/lib/route-templates.ts
- Additional sections remain in the raw snapshot (47 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [hydrogen-migrate](https://shopify.dev/docs/storefronts/hydrogen/migrate) · [[90-Sources/hydrogen-migrate]]
