# Version 0.4.0 — commerce variant library

[Changelog](../governance/Design%20System%20-%20Changelog.md) · [Status](../governance/Design%20System%20Status%20and%20Roadmap.md) · [Variant playbook](../guides/Commerce%20Variant%20Library%20-%20Authoring%20Playbook.md)

All 45 components were regenerated as a **commerce variant library**: multiple selectable appearances per
component, size scales, tone and status axes, marketplace-grade price/badge/rating vocabulary, checkout
grade forms, and documented `--ss-<component>-*` hooks for every value. The release follows new research
into marketplace/storefront practice, the bundled storefront best-practices skill, and the shadcn/ui
variant model, and it adds the first commerce-specific semantic colours (sale, rating) with verified
contrast in every brand/mode combination. IDs, paths, dependency closures and profiles are unchanged;
every reference version is 0.4.0 and the Figma import snapshot was recaptured at that version.

## What changed

- **Variant depth.** 45 components now expose 183 variant values, 66 size values, 35 tone values and 214
  documented states, with 502 documented customization hooks (all counted from per-reference metadata).
  Highlights: button ×9 appearances ×5 sizes with shapes, spinner, success state and attached groups;
  product card ×7 frames with quick view, delivery/stock lines and honest badge priority; price with
  deal/save/EMI/free and unit context; rating with gold stars, marketplace chip, histogram panel and
  review input; badge with a count variant and sale/rating tones; variant picker with image swatches and
  a native dropdown fallback; quantity selector with inline/pill/select forms; delivery promise with a
  pincode check; forms with affix slots, coupon input groups, success states and 16px/48px mobile rules;
  feedback with banner alerts, search empty states, free-delivery progress, cart/promo toasts; navigation
  with promo headers, focusable scrollable tab lists, load-more pagination, checkout progress steppers;
  overlays with quick-view/confirm dialogs and cart/filter/full drawers using safe-area footers.
- **New semantic colours.** `--ss-color-sale` (+ `-subtle`) and `--ss-color-rating` (+ `-subtle`) with
  dark and editorial overrides. Static validation now checks 100 contrast pairs (up from 64), including
  sale/rating text on every surface and solid-sale ink.
- **Tweakability contract.** Every component documents `data-variant` / `data-size` / `data-tone` /
  `data-state` attributes plus `ss-<component>--<value>` class aliases; variant rules only set hook
  variables and base rules read them with token fallbacks, so a project can restyle any variant without
  editing component CSS. Contracts gained variant-selection tables with commerce copy and variable tables.
- **Documentation.** New [commerce variant playbook](../guides/Commerce%20Variant%20Library%20-%20Authoring%20Playbook.md)
  and three dated research notes (pattern catalog, shadcn API mapping, skill requirements brief) under
  `references/`. The contribution template links the playbook; the authoring rules are enforceable.
- **Fixes.** `<code>` strings wrap instead of overflowing reference pages at 320px; breadcrumb labels
  clamp to their container; scrollable tab lists are keyboard focusable; drawer visibility/inset and
  bottom/full sizing corrected during browser verification; cart-item busy/removed states use
  contrast-safe treatments.

## Compatibility and migration

- Additive only: no class, attribute, ID, ARIA hook, path or dependency was removed, and existing
  reference links, patterns, layouts, templates and adapter guidance keep working. New aliases
  (`default`→`primary`, `destructive`→`danger`) are conveniences, not renames.
- Projects that overrode old defaults should re-check: star/rating colour is now the rating token (not
  the action colour), discount pills use the sale token (not success), badge counts and sale bars use
  `--ss-color-sale`, and checkout inputs keep ≥16px text at touch sizes by design.
- Re-export selected sources before upgrading; source hashes changed for every regenerated reference.

## Verification

- `tools/build.py` — 209 tokens, 4 brand/mode combinations, 65 styles, 73 catalog entries.
- `tools/validate.py` — **PASS**, zero errors (metadata/catalog agreement, links, unique labels, ARIA
  targets, CSS variables, 100 contrast pairs across four brand/mode combinations).
- `tools/browser-check.mjs` — **PASS**: 584 reference cases (73 references × 2 brands × 2 modes × 2 widths;
  axe WCAG 2.0/2.1/2.2 A/AA at desktop width; 320px overflow) with 14 keyboard/interaction checks and
  0 failures. Results are recorded in `previews/qa/design-system-browser-results.json`.
- `tools/commerce-check.mjs` — PASS (16 purchase-panel/product-page cases, 2 tenant radius checks,
  2 compiled/source export checks). `tools/tenant-check.py` — PASS. The template project manifest now
  pins `designSystemVersion: 0.4.0` so exports resolve against this release.
- Figma's import snapshot (`figma/reference-snapshot.generated.json`) was recaptured at 0.4.0 for all 73
  editable references. The native Figma file requires a manual re-import (`figma/import-library.js`).
- Platform acceptance and assistive-technology checks remain project work.

## Known limitations

- Live platform integration (Shopify/WordPress/Odoo/React) is unchanged and remains a guide.
- Express checkout, cart, account, payment, review and inventory data are adapter responsibilities;
  references are illustrative and label sample data.
- Composition-level needs identified by the research — country selector, megamenu, mini-cart composite,
  product slider, review list composite, sticky mobile buy bar, announcement countdown — remain pattern
  work for a future release; no new IDs were added in 0.4.0.
- The native Figma file still shows the 0.2.0 button family until `figma/import-library.js` is rerun.
