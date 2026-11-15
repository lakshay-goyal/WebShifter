---
title: "Component reuse and variant audit"
type: "repository"
updated: "2026-11-15"
status: "repository-observation"
summary: "Eighty-four component families, expressive section variants, client recipes and bounded contract verification."
sources: []
repo_paths: ["modules/components", "bin/components.mjs", "config/storefront-parity.json", "docs/architecture/component-reuse.md", "wordpress/themes/agency-block-theme/sections/design-system.php"]
tags: ["wordpress", "01-repository", "components", "verification"]
api_versions: []
---

# Component reuse and variant audit

The task compared the native WordPress library with the sibling Shopify shared
component library. Initial inspection found 76 components and a manifest-driven
PHP/Gutenberg prop API already in place. Primitive coverage was broad; several
larger patterns had only tone/alignment or column options, and ButtonGroup had no
native family counterpart.

## Result and ownership

The library now contains 77 families (497 props, 524 slots, 742 documented CSS
hooks). Added `button-group` by composing the existing button renderer. Added
meaningful layouts to feature-grid, FAQ, testimonial, trust-signals,
pricing-comparison, media-gallery, reviews-summary and shop-toolbar. All previous
default layouts remain. Pricing table mode renders a semantic table; empty plan
lists still produce no fabricated plans.

The catalogue generator now publishes defaults and allowed parameter values.
Its strict check requires multiple consumed appearance/layout choices per family.
The gallery has read-only component/theme/density controls and compares layouts.
The [reuse guide](../../docs/architecture/component-reuse.md) documents per-client,
section, instance and exact CSS-value tuning plus platform differences. New
button-group family coverage is included in the parity contract.

Services retain ownership of data and mutations. These presentation additions do
not make Shopify and WordPress interaction APIs identical: the WordPress image
gallery has grid/stacked/featured layouts; Shopify also has selected-thumbnail
behavior. Native order-list and Shopify shipping timelines have different props.
Live storefront adapters expose their own supported subset of standalone props.

## Evidence and limits

Executed on 2026-11-11 against the local Docker development stack:

- `components:check:strict`, generated catalogue and composition validation pass.
- `agency lint --all` passes for 28 service manifests.
- `bun run check`: 11 CLI tests and storefront parity pass; optional parity check
  against the sibling Shopify source hashes passes.
- PHP lint passes for all five added/modified PHP files.
- `agency sync` succeeds; health endpoint returns `ok: true`.
- 77 helper/block component smoke renders and combined serialized gallery pass.
- `components:variants`: 1,451 parameter/example cases pass through PHP and
  serialized Gutenberg content; invalid enum fallback, nested button/anchor size
  and disabled propagation, and pricing table semantics/empty plans pass.
- 67 storefront integration checks pass.
- Local commerce smoke passes nonce/auth denial, catalogue, cart quantities/stock,
  variation, coupon, shipping, native checkout, persisted order and confirmation
  authorization; its fixtures are cleaned up through the existing smoke runner.
- Pricing gallery HTTP response contains cards/table/compact markup and requested
  luxury/compact preview scopes. Browser accessibility inspection shows the
  feature-grid variants and preview controls.

Browser DOM/screenshot methods failed with a tool `timeoutMs` error; native
accessibility inspection succeeded, but the native screenshot surfaced the user's
separate fullscreen video. No screenshot or responsive visual pass is claimed for
this change. Review the chosen composition at small/wide widths and in the editor
before client delivery. The exhaustive parameter loop is one axis at a time,
not the Cartesian product of all options or proof of keyboard/focus behavior.

Repository drift was inspected against the previous snapshot and corresponds to
this task's component, gallery, catalogue, script and guide changes. A new immutable
snapshot records the reconciled source; previous evidence remains unchanged.

Related: [[05-Services/components]], [[01-Repository/Storefront Parity]].

## Expressive-library follow-up (2026-11-15)

A follow-up expanded the registry to 84 families/547 props/594 slots/958 hooks,
added 11 sibling React patterns and synchronized version-2 contracts and four
composition recipes. Runtime adapters now consume the expanded Hero/product/
collection renderers and Woo product spotlight. Strict checks, CLI contracts,
all-module lint and PHP syntax pass. The formal manifest schema now includes the
already-used `sections` category. Generated catalogue and module sync completed.
These local checks do not replace the earlier historical evidence or claim a new
live editor, browser, provider or checkout certification.
