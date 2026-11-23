# Validation evidence

[Home](../../Design%20System%20-%20Home.md) · [Verification guide](../../guides/Component%20and%20Platform%20Verification%20-%20Guide.md)

This report summarizes saved automated results for the canonical reference library. It does not certify accessibility or validate platform adapters.

## Static checks

Run: 2026-11-08T04:35:47.768008+00:00 · Result: **PASS**

| Check | Count |
| --- | ---: |
| generated_navigation_artifacts | 18 |
| Unique Obsidian graph note labels | 211 |
| Existing local Markdown/HTML/CSS-import targets | 1589 |
| Markdown notes | 218 |
| Standalone HTML pages including catalog | 81 |
| figma_reference_mappings | 73 |
| Base tokens resolved | 217 |
| Selected contrast pairs across four brand/mode combinations | 104 |
| Unique catalog entries with metadata/dependency checks | 80 |

Metadata/catalog agreement, acyclic dependency IDs, unique HTML IDs, ARIA/label targets, required CSS variables and selected text/UI color pairings were checked. [Raw static results](design-system-static-results.json).

## Browser reference checks

Run: 2026-11-08T04:23:43.067Z · Result: **PASS** · Chromium engine: 156.0.8078.74

- 640 reference cases: 80 references × 2 brands × 2 modes × 2 widths (1280px and 320px).
- 320 axe scans at desktop width with WCAG A/AA rule tags; mobile cases check page overflow.
- 0 cases with page-level horizontal overflow.
- 14 interaction/flow checks, including keyboard widgets, modal background/focus, forms, preview theme messaging, reduced motion, no-JS fallback and source export.
- The checker used the installed compatible Chromium browser when the Playwright download was incomplete. Its explicit browser option allows reproduction.

| Interaction | Result |
| --- | --- |
| Tabs: manual activation and keyboard focus | PASS |
| dialog: modal lifecycle, focus and Escape | PASS |
| drawer: modal lifecycle, focus and Escape | PASS |
| Quantity: bounds and invalid input | PASS |
| Tooltip: focus, Escape and reset | PASS |
| Disclosure: Escape returns focus | PASS |
| Validation: linked errors and success recovery | PASS |
| Purchase: selected options and local feedback | PASS |
| Search, filters and authentication previews remain local | PASS |
| Toast, range, consent and gallery feedback | PASS |
| Progressive enhancement: native content without JavaScript | PASS |
| Catalog: search, theme messaging, custom values and reset | PASS |
| Reference style direction and reduced motion | PASS |
| Export: dependency closure, source hashes and overwrite guard | PASS |

[Raw browser results](design-system-browser-results.json). Contrast scans wait for theme transitions to settle; this evaluates stable rendered themes.

## Ecommerce and tenant checks

Result: **PASS**; 16 purchase-form cases, 2 tenant scope checks and 2 compiled/source export checks. [Raw results](commerce-results.json). Tenant configuration rejection checks run with `python3 tools/tenant-check.py`.

## Figma handoff

73 catalog IDs mapped to native editable references; seven local-only references are listed in `pendingNative`. The audited native file records the 0.2.0 Button family and requires the documented re-import to match the 0.5.0 source set. No complete-UI raster fills appear in the audited pages. Shared variable bindings and text styles are recorded in [Figma results](figma-results.json). Visual review sampled the cover, action/form/commerce specimens and product composition; this is not a claim that every client content/theme combination was reviewed. Inter substitutes for the web system-ui stack.

## Agent navigation

Offline retrieval replay: 14/14 fixtures pass; tokenizer-counted retrieval payload reduced 51.53% under the documented policies. This is not live model usage or a shopper-retention measurement. [Method and limits](../../benchmarks/Retrieval%20Benchmark%20-%20Guide.md), [summary](../../benchmarks/results/summary.json), [point-by-point audit](../../governance/Notion%20Navigation%20-%20Audit.md).

Navigation regression checks cover source preservation, alias lookup, staged reads, graph errors, reverse consumers, template export, version/overwrite guards, retrieval modes and six local skill structures. Live provider input/output comparison and fresh-session skill activation remain pending.

## Pending project acceptance

Human assistive-technology testing, text enlargement/zoom, complete RTL support, forced-colors review, actual client assets, editor integration and real server/cart/authentication flows remain project-specific work. Shopify, WordPress/WooCommerce, Odoo and React adapters remain guide status. No live platform installation was tested.

Screenshots are local QA artifacts and can be regenerated; they are excluded from version control. The raw JSON is retained as reviewable evidence.
