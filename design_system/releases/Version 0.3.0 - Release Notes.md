# Version 0.3.0 — ecommerce component variants

[Changelog](../governance/Design%20System%20-%20Changelog.md) · [Status](../governance/Design%20System%20Status%20and%20Roadmap.md)

All 45 components were regenerated for ecommerce work with **multiple selectable variants, size scales,
tone attributes and complete state coverage**. Every reference now includes a variant gallery that names
the role of each appearance and its exact class / data-attribute contract. IDs, paths, dependency
closures, category routers and profiles are unchanged; every reference/design version is 0.3.0 and the
Figma import snapshot was recaptured at that version.

## What changed

- **Variant API (shadcn-inspired, framework-agnostic).** Each component defines
  `data-variant` / `data-size` / `data-tone` attributes plus equivalent `.ss-<component>--<value>`
  modifier classes. Existing 0.2.x markup keeps working: `secondary`, `danger`, badge/alert tones and
  the `small` size alias remain valid. The alert component token typo
  (`--ss-component-alert---ss-alert-ink`) is fixed to `--ss-component-alert-ink` / `-fill`.
- **Customization contract.** Every component exposes documented `--ss-<component>-*` variables with
  theme-token fallbacks (radius, fill, color, border, padding, sizes). Component metadata adds
  `props`, `states`, `slots`, `customization` and `commerceUse` blocks so an agent can pick and tune a
  variant without editing component CSS.
- **Ecommerce coverage.** Button gains outline/ghost/link/express appearances and sizes; price gains
  sale/compare-at/discount/range/unavailable states; rating gains a marketplace chip, histogram panel
  and input group; product cards cover marketplace/editorial/compact/horizontal layouts; badges cover
  discount, stock and condition labeling; quantity selectors, variant pickers, cart lines and delivery
  promises gained their real-world variants; forms gained outline/filled/underline and tile/soft
  choice patterns; overlays gained widths/edges and shared backdrop tokens; skeleton states mirror
  product grids and PDP layouts.
- **Foundations.** New `--ss-shadow-subtle` primitive for card-level elevation and shared demo-gallery
  scaffolding (`.ss-demo-variants`, `.ss-demo-variant`, `.ss-demo-row`, `.ss-demo-grid`, …) used by all
  reference pages.

## Compatibility and migration

- Consumers can keep existing markup. To adopt variants, change one attribute or add one modifier class
  per instance — no structural rewrites.
- One dependency was added: `product-card` now declares `button` for its quick-add action (button was
  already inside the ecommerce closure, so profile counts are unchanged). `date-input` and `file-input`
  stopped borrowing the `field` help class and style their own help text.
- Projects that overrode old defaults should re-check: button hover now repaints per variant (the 0.2.x
  danger variant had no hover distinction), disabled controls keep 0.6 opacity across components, and
  overlays use token-driven backdrops (`--ss-dialog-backdrop`, `--ss-drawer-backdrop`).
- Re-export selected sources before upgrading; source hashes changed for all regenerated references.

## Verification

- `tools/build.py` — 197 tokens, 4 brand/mode combinations, 65 styles, 73 catalog entries.
- `tools/validate.py` — **PASS**, zero errors (metadata/catalog agreement, links, IDs, ARIA targets,
  CSS variables, 64 contrast pairs across four brand/mode combinations).
- `tools/browser-check.mjs` — **PASS**: 584 reference cases (73 × 2 brands × 2 modes × 2 widths,
  axe WCAG 2.0/2.1/2.2 A/AA at desktop width, overflow at 320px) and 14 keyboard/interaction checks.
  The checker now ignores intentionally infinite decorative animations when settling themes and uses
  the first close control in multi-action dialogs; assertions are unchanged.
- `tools/commerce-check.mjs` — **PASS**: 16 purchase-panel/product-page cases, 2 tenant radius checks,
  2 compiled/source export checks. `tools/tenant-check.py` — **PASS**.
- `previews/qa/Design System - Validation Report.md` is regenerated from these results.
- Figma's import snapshot (`figma/reference-snapshot.generated.json`) was recaptured at 0.3.0. The
  native Figma file still shows the 0.2.0 button family; run `figma/import-library.js` to refresh the
  editable library. Platform acceptance and assistive-technology checks remain project work.

## Known limitations

- Live platform integration (Shopify/WordPress/Odoo/React) is unchanged and remains a guide.
- Express checkout, account, payment and cart data are adapter responsibilities; references are
  illustrative and label sample data.
- The Figma file requires a manual re-import to reflect the new variant galleries.
