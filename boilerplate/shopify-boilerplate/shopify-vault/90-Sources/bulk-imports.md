---
title: "Bulk import data with the GraphQL Admin API"
type: "source"
updated: "2026-11-06"
status: "outline-reviewed"
summary: "Official reference for Bulk import data with the GraphQL Admin API; consult linked topic notes for repository-specific synthesis."
sources: ["bulk-imports"]
repo_paths: []
tags: ["shopify", "sources"]
api_versions: []
---

# Bulk import data with the GraphQL Admin API

## Relevance and provenance

Official reference for Bulk import data with the GraphQL Admin API; consult linked topic notes for repository-specific synthesis.

- Stable source ID: `bulk-imports`
- Requested official URL: [https://shopify.dev/docs/api/usage/bulk-operations/imports](https://shopify.dev/docs/api/usage/bulk-operations/imports)
- Canonical URL declared by source: [https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/imports](https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/imports)
- Retrieved Markdown URL: [https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/imports.md](https://shopify.dev/docs/apps/build/apis/graphql-admin/bulk-operations/imports.md)
- Capture date: 2026-11-06; reviewed 2026-11-06
- Declared API version: `not declared / unversioned guide`
- Review depth: **outline-reviewed**
- Review scope: Document title, description, outline, and relevance triage. Open exact sections/schema before implementation.
- Immutable bytes: 38001; SHA-256: `cf0cd7e7d89068271fe250f02b2192fb06ab55e68912ad728104b799b2e04736`
- [Read local official Markdown snapshot](../raw/shopify/2026-11-06/bulk-imports-cf0cd7e7d890.md)

## Source outline

- Bulk import data with the Graph​QL Admin API
- Requirements
- Limitations
- How bulk importing data works
- Listing and filtering bulk operations
- Create a JSONL file and include Graph​QL variables
- Upload the file to Shopify
- Generate the uploaded URL and parameters
- POST https://{shop}.myshopify.com/admin/api/{api\_version}/graphql.json
- GraphQL mutation
- JSON response
- Upload the JSONL file
- Create a bulk mutation operation
- Example
- Wait for the operation to finish
- Option A. Subscribe to the `bulk_operations/finish` webhook topic
- POST https://{shop}.myshopify.com/api/{api\_version}/graphql.json
- GraphQL query
- Option B.​Poll the status of the operation
- Retrieve the results
- Operation success
- Operation failures
- Manage concurrent operations
- Run concurrent operations
- Additional sections remain in the raw snapshot (30 headings in total).

## Use and refresh

This dossier is provenance/navigation, not a claim that every field/example is compiled into the wiki. Use the topic backlinks/index for local synthesis and the snapshot for exact detail. Read live official docs and the selected schema before changing an integration, especially for moving `latest`/unversioned guides or canonical redirects. Preserve prior snapshots; record changes in log and dependent notes.

## Related notes

[[90-Sources/Source Registry]]

## Official sources

- [bulk-imports](https://shopify.dev/docs/api/usage/bulk-operations/imports) · [[90-Sources/bulk-imports]]
