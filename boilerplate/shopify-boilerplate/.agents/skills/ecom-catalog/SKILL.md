---
name: ecom-catalog
description: Validate client product-folder metadata and assets and plan reliable Shopify catalog ingestion.
---

# ecom-catalog — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read context/data/products/*/metadata.json and inspect product images/mockups. Validate stable IDs, unique SKUs, prices/currency, options/variant combinations, inventory authority, physical/digital/subscription properties, media ownership/alt text and safe paths. Missing data becomes a specific question rather than an invented product claim. Keep source assets immutable.

Produce context/catalog/normalized.json, validation.json, media-manifest.json and import-plan.json. Plan server-side Admin API import with exact version verification, stable client-ID to Shopify-ID mapping, dry-run differences, resumable batches, media processing checks and per-record failure reports. Preserve merchant edits according to field ownership. Do not infer deletion from omitted files. Product input files seed the live catalog; after handoff the approved Shopify admin/catalog authority controls prices, stock and media. An import script or successful request alone is not reconciliation evidence.

## Packaging and completion

Complexity: **medium**. Suggested supporting subfolders: **1–2**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Product truth and design dependencies

Use [the three-input contract](../../harness/THREE-INPUTS.md) to connect product media
and category-specific facts to the asset/readiness plan. Keep synthetic prototype
fixtures visibly separate from the live catalog. An estimated product count and
"a colleague will provide it" are dependencies, not importable catalog data.
Preserve authentic variant appearance, materials, dimensions, prices and stock.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-catalog: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
