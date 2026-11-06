---
title: "Upgrade from Checkout Sheet Kit"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Upgrade from Checkout Sheet Kit; consult linked topic notes for repository-specific synthesis."
sources: ["checkout-kit-upgrade"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Upgrade from Checkout Sheet Kit

## Relevance and provenance

Official reference for Upgrade from Checkout Sheet Kit; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `checkout-kit-upgrade`
- Requested official URL: [https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4.md](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 26787; SHA-256: `cda1efeb5ab724e6ecf31f1a549f08a8f691e8d72611241670d18251046775a7`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/checkout-kit-upgrade-cda1efeb5ab7.md)

## Source outline

- Upgrade from Checkout Sheet Kit
- Why upgrade
- What changed at a glance
- Requirements
- Step 1: Update dependencies and imports
- Update dependencies
- Step 2: Rename entry points and configuration
- Rename entry points and configuration
- Step 3: Update how you launch checkout
- Launch checkout
- Step 4: Adopt the event model
- Handle completion and live checkout state
- Web pixel callbacks are removed
- Event payloads redact buyer PII by default
- Step 5: Update error handling
- Handle checkout failure
- Step 6: Move theming to Appearance
- Update theming
- Step 7: Move link-click handling to the link policy
- Intercept link taps
- Step 8: Review preloading
- Reference: v3 to v4 renames
- Next steps

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [checkout-kit-upgrade](https://shopify.dev/docs/storefronts/mobile-next/checkout-kit/upgrade-to-v4) · [[90-Sources/checkout-kit-upgrade]]
