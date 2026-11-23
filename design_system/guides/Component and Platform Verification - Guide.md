# Verify the contract in context

[Guides](Agent%20Workflows%20-%20Overview.md) · [Current automated report](../previews/qa/Design%20System%20-%20Validation%20Report.md)

## Local checks

`python3 tools/build.py` resolves token aliases and builds CSS, previews and distribution metadata. `python3 tools/validate.py` checks paths, relative Markdown/HTML links, catalog and metadata agreement, dependency cycles, declared CSS variables, unique HTML IDs, label/ARIA targets, token type/alias consistency and selected color pair contrast.

With the preview server running, `npm run test:browser` visits every executable reference in light and dark mode at desktop and narrow widths, runs axe checks, tests tab selection, dialog/drawer lifecycle, quantity limits, tooltip dismissal, local forms, theme controls and distribution export. Run `python3 tools/report.py` after checks to refresh the readable QA report from the saved JSON evidence. See that report for measured scope and failures. Automated checks do not establish complete accessibility or platform compatibility.

## Human acceptance

- Keyboard: complete tasks without a pointer; focus remains visible, predictable and unobscured.
- Assistive technology: check names, groups, errors and announcements with representative screen readers on supported browser/device combinations.
- Content: translated long text, missing media, empty and error data, zero and large amounts, unusual names and permitted special characters.
- Layout: 320 CSS pixels, text enlargement, zoom, reflow, RTL and forced colors where supported. Wide data tables may scroll inside their labelled region.
- Motion: reduced-motion preferences remove decorative transitions; no autoplay or flashing.
- Integration: real server validation, stale responses, authorization, retries, duplicate submission and authoritative result display.

## Platform acceptance

Shopify: storefront and editor reloads, snippets/sections, variant availability, money formatting and real cart mutations. WordPress: editor/front-end parity, theme/plugin styling, persisted block attributes, dynamic data and WooCommerce flows. Odoo: exact version, asset bundle, view inheritance and component lifecycle. Restricted surfaces: use the supported native component API and document unavoidable visual differences.

Keep a project acceptance record with device/browser versions, date, scenarios, evidence and unresolved issues. Do not promote a guide-only adapter to validated status from a static screenshot.
