---
title: "Use extensions to surface app actions"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Use extensions to surface app actions; consult linked topic notes for repository-specific synthesis."
sources: ["sidekick-actions-guide"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Use extensions to surface app actions

## Relevance and provenance

Official reference for Use extensions to surface app actions; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `sidekick-actions-guide`
- Requested official URL: [https://shopify.dev/docs/apps/build/sidekick/build-app-actions](https://shopify.dev/docs/apps/build/sidekick/build-app-actions)
- Canonical URL declared by source: [https://shopify.dev/docs/apps/build/sidekick/build-app-actions](https://shopify.dev/docs/apps/build/sidekick/build-app-actions)
- Retrieved Markdown URL: [https://shopify.dev/docs/apps/build/sidekick/build-app-actions.md](https://shopify.dev/docs/apps/build/sidekick/build-app-actions.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 79880; SHA-256: `b430c0671053d38eaea933a8e1bfc79e8a7bbce3776f5e80c3aac965341c4c71`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/sidekick-actions-guide-b430c0671053.md)

## Source outline

- Use extensions to surface app actions
- Example: Edit email content
- Expose actions to Sidekick
- Requirements
- Example: Allow Sidekick to edit email content with an admin link
- Create an app extension
- App action link
- Edit extension folder structure
- extensions/open-email/shopify.extension.toml
- Register your extension as an intent
- Declare the extension schema
- ./email-schema.json
- Write your tools schema
- ./tools.json
- Map intent values into the URL
- How placeholder substitution works
- `mapTo`
- `fieldName`
- `matchValue`
- Example: campaign edit with `{id}` substitution
- extensions/open-campaign/shopify.extension.toml
- ./campaign-schema.json
- Example: rename a field with `fieldName`
- ./review-schema.json
- Additional sections remain in the raw snapshot (79 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [sidekick-actions-guide](https://shopify.dev/docs/apps/build/sidekick/build-app-actions) · [[90-Sources/sidekick-actions-guide]]
