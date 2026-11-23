---
title: "Metafields and metaobjects"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Model typed custom commerce data with deliberate ownership, access, and storefront contracts."
sources: ["custom-data", "metafields", "metaobjects", "metafields-set", "hydrogen-data"]
repo_paths: ["docs/activation.md", "apps/storefront/app/routes/product.tsx"]
tags: ["shopify", "admin"]
api_versions: ["2026-10"]
---

# Metafields and metaobjects

Metafields extend an existing resource with typed values; metaobjects define reusable structured entities with fields and references. They can connect admin configuration, storefront merchandising, Functions input, and agent discoverability. They are not a general secret store or replacement for durable job/session storage.

## Model before UI

Define the owner resource, namespace/key or type, field names/types, validations, cardinality, localization, references, access permissions, and deletion behavior. Distinguish app-owned definitions/entries from merchant-owned data and record who may edit each. A namespace naming convention is not by itself access control.

Create definitions through current Admin APIs or merchant settings, then entries/values. Storefront access is deliberate: buyer-readable custom data needs the appropriate access/publication configuration and a matching Storefront query. A value stored through Admin does not guarantee public readability. Customer-private data and tokens must remain private.

## Cross-surface use

- Product facts and size-guide references feed the product loader and structured components.
- Reusable editorial/metaobject content can feed home/collection/navigation features.
- Function configuration commonly uses supported metafields queried in its input; shape and defaults must match the Function schema.
- Admin settings UI validates and saves values; checkout/account extensions need declarations/capabilities appropriate to their target.
- Agent-facing data must be intentionally discoverable and read under the correct actor's authorization.

## Concurrency and migrations

Read `metafieldsSet` for batch atomicity, typed value serialization, userErrors, and supported compare-digest behavior before writing. Use an expected digest when concurrent updates must not overwrite a newer value. Do not apply that mechanism to unrelated mutations by analogy.

Version custom schemas. A migration should create/validate definitions, backfill safely, tolerate old/missing data, switch consumers, and retire old fields after evidence. Keep definition scripts and sample schemas in the client repo; do not commit production customer exports.

## Repo state

No definition scripts or populated custom-data module exists here. Use a feature-specific implementation with actual definitions, query fields, fallback UI, access checks, and merchant edit-to-render verification. Test missing/invalid references, unpublished entries, locale changes, unauthorized writes, concurrent edits, and deletion.

## Related notes

[[02-Architecture/Data Ownership]] · [[03-Storefront/Content and Navigation]] · [[05-Extensions/Functions Architecture]] · [[07-Agents/Sidekick Extensions]]

## Official sources

- [custom-data](https://shopify.dev/docs/apps/build/custom-data) · [[90-Sources/custom-data]]
- [metafields](https://shopify.dev/docs/apps/build/custom-data/metafields) · [[90-Sources/metafields]]
- [metaobjects](https://shopify.dev/docs/apps/build/custom-data/metaobjects) · [[90-Sources/metaobjects]]
- [metafields-set](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/metafieldsSet) · [[90-Sources/metafields-set]]
- [hydrogen-data](https://shopify.dev/docs/storefronts/hydrogen/data-fetching) · [[90-Sources/hydrogen-data]]

## Repository evidence

- [docs/activation.md](../../docs/activation.md)
- [apps/storefront/app/routes/product.tsx](../../apps/storefront/app/routes/product.tsx)
