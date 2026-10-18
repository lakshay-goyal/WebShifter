# Changelog

[Governance](Design%20System%20Maintenance%20-%20Overview.md)

## 0.4.0 — 2026-10-19

Commerce variant library. All 45 components regenerated with deeper variants, marketplace price/badge/rating vocabulary and checkout-grade forms, following new marketplace research, the bundled storefront best-practices skill and the shadcn/ui variant model. 183 variant values, 66 sizes, 35 tones, 214 states and 502 documented `--ss-<component>-*` customization hooks (counted from metadata). New `--ss-color-sale`/`--ss-color-rating` semantic colours with dark + editorial overrides; static contrast checks extended 64 → 100 pairs. Button ×9 appearances ×5 sizes with spinner/success/attached groups; product card ×7 frames with quick view and delivery/stock lines; price deal/save/EMI/free; rating gold stars, chip and histogram; badge count variant + sale/rating tones; variant picker image swatches + dropdown; quantity selector inline/pill/select; delivery promise pincode; forms affixes/coupon groups/success states; feedback banner/search-empty/free-delivery/cart-toast; navigation promo header, focusable scroll chips, load-more pagination, progress stepper; overlays quick-view/confirm/cart/filter/full with safe-area footers. New [commerce variant playbook](../guides/Commerce%20Variant%20Library%20-%20Authoring%20Playbook.md) plus three research notes under `references/`. Fixes: code wrapping and breadcrumb/label overflow at 320px, focusable scrollable tab lists, drawer visibility/inset/size corrections, contrast-safe cart-item states. Additive only — no removals; 73 IDs, closures and profiles unchanged; all references bumped to 0.4.0 and the Figma snapshot recaptured. See [the release notes](../releases/Version%200.4.0%20-%20Release%20Notes.md).

## 0.3.0 — 2026-10-19

Regenerated all 45 components as an ecommerce variant library. Every reference now ships multiple selectable appearances (button ×7, product card ×4, badge/pricing/rating/cart/forms/overlays per matrix), size scales, tone attributes and full state coverage, with shadcn-style naming: `data-variant` / `data-size` / `data-tone` attributes plus equivalent `ss-<component>--<value>` classes, and documented `--ss-<component>-*` customization variables with token fallbacks. Metadata adds structured `props`, `states`, `slots`, `customization` and `commerceUse` blocks; contracts add variant-selection and customization tables; demo galleries replace the single-example pages. Added `--ss-shadow-subtle`; fixed the alert component token names; added the `small` size alias for 0.2.x compatibility. 73 IDs, dependency closures and profiles unchanged; all reference versions bumped to 0.3.0 and the Figma import snapshot recaptured (native file re-import pending). Build, static validation, browser regression (584 cases + 14 interactions, axe WCAG A/AA) and commerce/tenant checks pass. See [the release notes](../releases/Version%200.3.0%20-%20Release%20Notes.md).

## 0.2.1 — 2026-10-19

Reviewed the Notion root and all ten child tasks. Added generated hierarchical navigation, an 8.4KB agent index, selective dependency/context tools, CSS/token ownership lookup, enforced retrieval modes and six repository-local skills. Per-reference metadata now generates the catalog and derived projections. Consolidated universal boilerplate without moving contract paths or changing canonical HTML/CSS/JS. Template-aware exports share the graph resolver. See [the point-by-point audit](Notion%20Navigation%20-%20Audit.md) and [retrieval benchmark](../benchmarks/Retrieval%20Benchmark%20-%20Guide.md). Live model-usage comparison remains pending; Figma visual version stays 0.2.0.

## 0.2.0 — 2026-10-18

Focused navigation on ecommerce; condensed repeated contract prose; added UX research/rules, component role tokens, locally compiled Tailwind styles, tenant theme export and Figma library/import sources. Added delivery-promise and order-status. Stable IDs remain; 41 core and 32 optional references. See [migration and boundaries](../releases/Version%200.2.0%20-%20Release%20Notes.md) and [compression measurements](Documentation%20Compression%20-%20Record.md).

## Unreleased — Descriptive filenames

Renamed 131 Markdown notes and their reference assets to make Obsidian graph labels unambiguous. Updated links, metadata, build/export/preview/report tools, and documented the [naming conventions](File%20Naming%20-%20Vault%20Guide.md) and [path migration](migrations/Descriptive%20File%20Names%20-%20Migration.md). Component IDs remain stable.

## 0.1.0 — 2026-10-16

Initial reference release based on the supplied design-system conversation: token sources/build, two brands with light/dark modes, density controls, 44 components, six layouts, 13 patterns, eight page recipes, platform guides, project manifests, export tooling and local previews.

This is the first central contract set. No existing client projects were migrated. See [release notes](../releases/Version%200.1.0%20-%20Release%20Notes.md) and [verification evidence](../previews/qa/Design%20System%20-%20Validation%20Report.md).
