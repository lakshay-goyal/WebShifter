---
name: ecom-catalog
<!-- platform:shopify -->
description: Validate client product-folder metadata and assets and plan reliable Shopify catalog ingestion.
<!-- /platform -->
<!-- platform:wordpress -->
description: Validate client product metadata and media before WooCommerce import.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-catalog — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read context/data/products/*/metadata.json and inspect product images/mockups. Validate stable IDs, unique SKUs, prices/currency, options/variant combinations, inventory authority, physical/digital/subscription properties, media ownership/alt text and safe paths. Missing data becomes a specific question rather than an invented product claim. Keep source assets immutable.

Produce context/catalog/normalized.json, validation.json, media-manifest.json and import-plan.json. Plan server-side Admin API import with exact version verification, stable client-ID to Shopify-ID mapping, dry-run differences, resumable batches, media processing checks and per-record failure reports. Preserve merchant edits according to field ownership. Do not infer deletion from omitted files. Product input files seed the live catalog; after handoff the approved Shopify admin/catalog authority controls prices, stock and media. An import script or successful request alone is not reconciliation evidence.

## Packaging and completion

Complexity: **medium**. Suggested supporting subfolders: **1–2**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress catalog

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read `context/data/products/*/metadata.json` and media. Validate stable IDs, globally unique SKUs, option combinations, decimal-string price/currency, physical/digital/subscription semantics, inventory authority, units, categories and safe relative media paths. Inspect actual assets; distinguish mockups/reference images from publishable product photography. Do not invent product claims or shipping/tax facts.

Use `python3 .agents/harness/cli.py validate` for supported mechanical checks and report additional semantic checks separately. Write `context/catalog/normalized.json`, `media-manifest.json`, `validation.json` and `import-plan.json`. Plan Woo CRUD/API-based, resumable stable-ID mapping, dry-run change previews, image/variant reconciliation, field ownership and explicit deletion decisions. Woo product administration owns subsequent merchandising edits; local metadata is staging input, not a runtime hardcoded catalog. Preserve merchant changes on re-import. Implement/test an importer as a scoped task when needed.

## Complexity budget

Medium step: normally 1–2 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Product truth and design dependencies

Use [the three-input contract](../../harness/THREE-INPUTS.md) to connect product media
and category-specific facts to the asset/readiness plan. Keep synthetic prototype
fixtures visibly separate from the live catalog. An estimated product count and
"a colleague will provide it" are dependencies, not importable catalog data.
Preserve authentic variant appearance, materials, dimensions, prices and stock.
For a private prototype with schema-valid records and client-supplied temporary values,
record `outcome: "prototype"`, `scope: "product"`, `prototype_only: true`,
`harness_product_schema_outcome: "passed"` and specific `blocking_reasons` in
`context/catalog/validation.json`. Keep the import plan unexecuted and live checkout
disabled. A production catalog needs real merchant prices, verified product truth
and an `outcome: "passed"` record before public verify/release.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-catalog: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Run `bun run harness:content` to inventory every supplied JSON leaf and media file, including custom category attributes and nonstandard view ordering. Resolve every entry to a runtime/private-review destination or a specific withholding/exclusion reason and owner. Preserve values/units/verification status through normalized data and the real adapter. Supply actual projection and rendered evidence by implementation; estimated/generated specs may be reviewed privately, never silently dropped or publicly asserted as verified.
