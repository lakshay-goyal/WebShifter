---
id: accordion
title: Accordion
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Accordion

Group optional supporting content into native disclosures.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/accordion-reference.html) · [CSS](reference/accordion.css) · [Metadata](accordion.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product details, care and shipping panels, FAQ groups, delivery and payment explanations, and account settings that a shopper reads on demand.

**Avoid:** required form fields, critical warnings, primary navigation, or hiding the price and the add-to-cart action inside a collapsed panel.

| Need | Variant |
| --- | --- |
| Product information panels stacked on a page | `divided` (default) |
| Free-standing disclosure cards (FAQ, settings) | `boxed` |
| Quiet supporting groups inside a panel or card | `soft` |
| A panel that starts expanded | `open` on that `details` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-accordion--*` | `divided` (default), `boxed`, `soft`; each sets borders, radius, padding and background. |
| root | `.ss-accordion` wraps independent `<details>` elements; it does not own open state. |
| summary slot | The `<summary>` is the trigger: a full-width flex row with at least one control height and a chevron marker drawn with `::after`. |
| content slot | Any block content inside `<details>`; the last child loses its bottom margin. |
| `open` | Native attribute per panel; panels are independent and multiple may be open at once. |

## Variants, states and behavior

Everything is native `<details>`/`<summary>`, so keyboard operation, expanded state and no-JS
behavior come from the browser: Enter or Space toggles, Tab reaches each summary, and no script is
needed anywhere on the reference page. The variant rules only shape the container — `divided` draws
one rule above the group and under each panel, `boxed` gives every panel a border and radius, and
`soft` drops borders for a subtle fill — while the marker rotates from a down chevron to an up
chevron on the `[open]` state. Hover changes paint only, and the summary keeps the shared focus
outline.

The reference shows all three containers, an initially open panel, keyboard and hover notes, and a
summary that wraps at 320px. Adapters should not re-implement the toggle in JavaScript; if they must
add animation or exclusivity, they keep the native state as the source of truth.

## Accessibility

Native disclosure semantics already expose the expanded state, so never add `role="button"` or
`aria-expanded` to a summary. Keep the summary text meaningful out of context, because it is the only
thing a screen reader user hears in a summary list. Summaries must not contain nested interactive
elements; if a panel needs a link, put it in the content. Do not animate layout in a way that breaks
`prefers-reduced-motion`, and keep the marker decorative — it is drawn in CSS with no text.

## Responsive and content rules

Summaries wrap instead of truncating, and long panel content follows the shared reading width.
Keep one container variant per page region, and keep panel numbering or heading order intact. A
collapsed panel must still be reachable when JavaScript fails, and the first panel should generally
start open so the region does not look empty.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-accordion-padding` | `--ss-space-4` | Block padding in the divided rhythm, full padding when boxed or soft. |
| `--ss-accordion-radius` | `--ss-radius-control` | Corner radius of boxed and soft panels. |
| `--ss-accordion-border-color` | `--ss-color-border` | Separator and panel border color. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
which panels exist per product, their copy, the starting open state, and any analytics around
disclosure; content must stay honest when a panel is collapsed.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1650)
