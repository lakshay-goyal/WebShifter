# Validation evidence

[Home](../../Design%20System%20-%20Home.md) · [Verification guide](../../guides/Component%20and%20Platform%20Verification%20-%20Guide.md)

This report summarizes saved automated results for the canonical reference library. It does not certify accessibility or validate platform adapters.

## Static checks

Run: 2026-10-16T18:03:34.248154+00:00 · Result: **PASS**

| Check | Count |
| --- | ---: |
| Unique Obsidian graph note labels | 135 |
| Existing local Markdown/HTML/CSS-import targets | 1148 |
| Markdown notes | 135 |
| Standalone HTML pages including catalog | 72 |
| Base tokens resolved | 118 |
| Selected contrast pairs across four brand/mode combinations | 64 |
| Unique catalog entries with metadata/dependency checks | 71 |

Metadata/catalog agreement, acyclic dependency IDs, unique HTML IDs, ARIA/label targets, required CSS variables and selected text/UI color pairings were checked. [Raw static results](design-system-static-results.json).

## Browser reference checks

Run: 2026-10-16T18:02:44.937Z · Result: **PASS** · Chromium engine: 154.0.8037.93

- 568 reference cases: 71 references × 2 brands × 2 modes × 2 widths (1280px and 320px).
- 284 axe scans at desktop width with WCAG A/AA rule tags; mobile cases check page overflow.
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

## Pending project acceptance

Human assistive-technology testing, text enlargement/zoom, complete RTL support, forced-colors review, actual client assets, editor integration and real server/cart/authentication flows remain project-specific work. Shopify, WordPress/WooCommerce, Odoo and React adapters remain guide status. No live platform installation was tested.

Screenshots are local QA artifacts and can be regenerated; they are excluded from version control. The raw JSON is retained as reviewable evidence.
