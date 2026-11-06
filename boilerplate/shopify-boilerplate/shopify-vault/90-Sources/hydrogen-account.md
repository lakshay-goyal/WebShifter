---
title: "Set up customer accounts"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Set up customer accounts; consult linked topic notes for repository-specific synthesis."
sources: ["hydrogen-account"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Set up customer accounts

## Relevance and provenance

Official reference for Set up customer accounts; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `hydrogen-account`
- Requested official URL: [https://shopify.dev/docs/storefronts/hydrogen/customer-accounts](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts)
- Canonical URL declared by source: [https://shopify.dev/docs/storefronts/hydrogen/customer-accounts](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts)
- Retrieved Markdown URL: [https://shopify.dev/docs/storefronts/hydrogen/customer-accounts.md](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 27062; SHA-256: `a210fe9e74b21eea4b9ec1c5e44f35d97c3b8d3ed22888cda602f6edc54a2b4d`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/hydrogen-account-a210fe9e74b2.md)

## Source outline

- Set up customer accounts
- How it works
- Requirements
- Step 1: Configure the Customer Account API
- Customer account environment variables
- .env
- Step 2: Create the customer session
- Customer session
- Create a session manager
- Cookie session manager
- Separate read-only and writable sessions
- Step 3: Register the account handlers
- Register account handlers
- Keep sign-in on your storefront
- Step 4: Sync cart buyer identity
- Cart buyer identity sync
- Step 5: Build the account page
- Load the account
- Account page
- lib/render-account.ts
- Step 6: Test sign-in locally with HTTPS
- Local HTTPS server
- Terminal
- Register local URLs
- Additional sections remain in the raw snapshot (25 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [hydrogen-account](https://shopify.dev/docs/storefronts/hydrogen/customer-accounts) · [[90-Sources/hydrogen-account]]
