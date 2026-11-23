---
id: accordion
title: Accordion
type: component
status: reference
version: 0.5.0
tags: [design-system, content]
---
# Accordion

Group optional supporting content into native disclosures.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/accordion-reference.html) · [CSS](reference/accordion.css) · [Metadata](accordion.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product details, size and fit, care and shipping panels, FAQ groups, delivery and payment explanations, and account settings that a shopper reads on demand.

**Avoid:** required form fields, critical warnings, primary navigation, or hiding the price and the add-to-cart action inside a collapsed panel.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Product information panels stacked on a page | `divided` (default) | Description, Size & fit, Returns |
| Free-standing disclosure cards (FAQ, settings) | `boxed` | How long does delivery take? |
| Quiet supporting groups inside a panel or card | `soft` | Delivery options, Payment help |
| Disclosure inside a card, drawer or dialog that already has edges | `plain` | Care, Reading a policy |
| A panel that starts expanded | `open` on that `details` | the first panel of a product group |
| A project glyph instead of the CSS chevron | `ss-accordion-sign` in the summary | chevron, plus |

`divided` keeps the earlier default look: one rule above the group and one under each panel. Every value in the "typical commerce copy" column is illustrative sample copy, not a claim about a real store.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-accordion--*` | `divided` (default), `boxed`, `soft`, `plain`; each sets borders, radius, padding and background. |
| root | `.ss-accordion` wraps independent `<details>` elements; it does not own open state. |
| summary slot | The `<summary>` is the trigger: a full-width flex row with at least one control height, `--ss-accordion-summary-gap` between text and sign, and a chevron marker drawn with `::after`. |
| `ss-accordion-sign` | Optional decorative sign element placed inside the summary (usually last). It replaces the CSS marker, rotates 180° on `[open]`, and takes `aria-hidden="true"`. |
| `ss-accordion-sign--plus` / `data-sign="plus"` | Sign barrel: draws a plus from two CSS bars and collapses the vertical bar on `[open]` to read as a minus. |
| content slot | Any block content inside `<details>`; the last child loses its bottom margin. |
| `open` | Native attribute per panel; panels are independent and multiple may be open at once. |

## Variants, states and behavior

Everything is native `<details>`/`<summary>`, so keyboard operation, expanded state and no-JS
behavior come from the browser: Enter or Space toggles, Tab reaches each summary, and no script is
needed anywhere on the reference page. The variant rules only shape the container — `divided` draws
one rule above the group and under each panel, `boxed` gives every panel a border and radius, `soft`
drops borders for a subtle fill, and `plain` removes the rules and tightens the panel padding for a
surface that already has edges — while the default marker rotates from a down chevron to an up
chevron on the `[open]` state. Hover changes paint only (summary colour, sign colour and sign fill)
and the summary keeps the shared focus outline.

A summary may carry an explicit sign instead of the CSS marker: adding a `.ss-accordion-sign` child
suppresses `summary::after` through `:has()`, so the two never render together. The default sign
rotates 180° on `[open]` (a chevron below a panel edge reads best), and the `--plus` or
`data-sign="plus"` sign is a plus that loses its vertical bar on `[open]` and reads as a minus. Both
signs are decorative: the `[open]` attribute is the state, and the summary text is the label.

The reference shows all four containers, the default marker, the chevron sign, the plus sign,
hover and focus notes, a summary that wraps at 320px, and three commerce compositions
(product-detail group, boxed help centre, checkout policy note). Adapters should not re-implement
the toggle in JavaScript; if they must add animation or exclusivity, they keep the native state as
the source of truth.

## Accessibility

Native disclosure semantics already expose the expanded state, so never add `role="button"` or
`aria-expanded` to a summary. Keep the summary text meaningful out of context, because it is the only
thing a screen reader user hears in a summary list. Summaries must not contain nested interactive
elements; if a panel needs a link or a definition list, put it in the content. A sign is
`aria-hidden="true"` and never the only cue for the open state. Do not animate layout in a way that
breaks `prefers-reduced-motion` — the foundation removes the sign and marker transitions there — and
keep the default marker decorative, because it is drawn in CSS with no text.

## Responsive and content rules

Summaries wrap instead of truncating, and long panel content follows the shared reading width. The
sign keeps its size and stays aligned to the first line box while the text wraps. Keep one container
variant per page region, keep panel numbering or heading order intact, and keep product panels to
about three before the group becomes a hunt. A collapsed panel must still be reachable when
JavaScript fails, and the first panel should generally start open so the region does not look empty.
Price, stock and the add-to-cart action stay outside the accordion on product detail.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-accordion-padding` | `--ss-space-4` | Block padding in the divided rhythm, full padding when boxed or soft, `--ss-space-2` when plain. |
| `--ss-accordion-radius` | `--ss-radius-control` | Corner radius of boxed and soft panels. |
| `--ss-accordion-border-color` | `--ss-color-border` | Separator and panel border colour; `plain` sets it transparent. |
| `--ss-accordion-background` | `--ss-color-surface-subtle` | Fill of soft panels. |
| `--ss-accordion-summary-gap` | `--ss-space-4` | Space between the summary text and the sign. |
| `--ss-accordion-summary-font-size` | `inherit` | Summary label size. |
| `--ss-accordion-summary-font-weight` | `--ss-weight-strong` | Summary label weight. |
| `--ss-accordion-sign-size` / `--ss-accordion-sign-icon-size` | `1.5rem` / `1.125rem` | Sign barrel and glyph size. |
| `--ss-accordion-sign-color` / `-color-hover` | `--ss-color-text-muted` / `--ss-color-action` | Sign ink at rest and on summary hover. |
| `--ss-accordion-sign-background` / `-background-hover` | `transparent` / 12% action wash | Sign barrel fill at rest and on summary hover. |
| `--ss-accordion-sign-bar` / `--ss-accordion-sign-bar-thickness` | `0.75rem` / `2px` | Plus sign bar length and thickness. |
| `--ss-accordion-sign-stroke` | `2` | SVG stroke width inside a sign. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
which panels exist per product, their copy, the starting open state, sign choice per surface, and any
analytics around disclosure; content must stay honest when a panel is collapsed.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1650)
