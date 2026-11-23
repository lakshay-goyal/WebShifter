---
title: "Verify webhook deliveries"
type: "source"
updated: "2026-11-06"
status: "section-reviewed"
summary: "Official reference for Verify webhook deliveries; consult linked topic notes for repository-specific synthesis."
sources: ["webhooks-https"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Verify webhook deliveries

## Relevance and provenance

Official reference for Verify webhook deliveries; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `webhooks-https`
- Requested official URL: [https://shopify.dev/docs/apps/build/webhooks/subscribe/https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https)
- Canonical URL declared by source: [https://shopify.dev/docs/apps/build/webhooks/verify-deliveries](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries)
- Retrieved Markdown URL: [https://shopify.dev/docs/apps/build/webhooks/verify-deliveries.md](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **section-reviewed**
- Review scope: Relevant architecture/constraints and implementation sections; large API references are not reviewed field by field.
- Immutable bytes: 7367; SHA-256: `129fcbc49c12180cf456a3fe662805d43e21bdc7da76d36007982bd0713b94d6`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/webhooks-https-129fcbc49c12.md)

## Source outline

- Verify webhook deliveries
- HMAC verification
- app/routes/webhooks.jsx
- Manual verification
- Compute HMAC digest
- Validate HMAC digest
- Ignoring duplicates
- HTTPS delivery considerations
- Respond with a 200 OK quickly
- Queue webhooks to handle traffic bursts
- Retries and failures
- Next steps

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [webhooks-https](https://shopify.dev/docs/apps/build/webhooks/subscribe/https) · [[90-Sources/webhooks-https]]
