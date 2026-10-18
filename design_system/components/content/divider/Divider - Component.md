---
id: divider
title: Divider
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Divider

Separate groups when spacing alone is insufficient.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/divider-reference.html) · [CSS](reference/divider.css) · [Metadata](divider.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a thematic break between sections, a labeled separator between checkout payment groups, or a vertical rule inside an inline meta row.

**Avoid:** drawing borders around every small item, using repeated rules to fake layout structure, or replacing headings with dividers.

| Need | Variant |
| --- | --- |
| Structural break between page or panel sections | `solid` (default) |
| Softer break before an area the shopper can still complete (voucher, note) | `dashed` |
| Low-emphasis rule inside a dense panel | `dotted` |
| Splitting a rule around wording such as "or pay with" | label slot `.ss-divider-label` |
| Separating inline facts in a meta row | `data-orientation="vertical"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-divider--*` | `solid` (default), `dashed`, `dotted`; each rule sets `--ss-divider-style`. |
| `data-orientation` / `ss-divider--vertical` | `horizontal` (default) or `vertical`; vertical rules stretch to the row and use `--ss-divider-min-block-size`. |
| `.ss-divider-label` | Optional label child. When present, the divider becomes a flex row with a rule on each side. |
| element | `<hr class="ss-divider">` for a meaningful thematic break; a `<div>` or `<p>` when a label or a decorative rule is needed. |

## Variants, states and behavior

The divider has no interaction states: no hover, focus, active, disabled or busy styling exists,
and it must not be given any. Style is the only axis, and each style rule simply declares
`--ss-divider-style`, which the base border and the labeled pseudo-elements read. Because the
labeled form draws its rules with `::before`/`::after`, it needs a non-void element — keep the
native `<hr>` for unlabeled breaks.

The reference demonstrates all three styles, a labeled divider, a vertical rule in a meta row and
the spacing hook. Sample wording such as "or pay with" is illustrative checkout copy; the adapter
owns the real payment options and must not advertise a method that is unavailable.

## Accessibility

`<hr>` is exposed as a separator for assistive technology, so use it only when the break carries
meaning; purely decorative rules belong on a `<div>` and should be hidden with
`aria-hidden="true"` when they add nothing. A labeled divider is read as ordinary text, so the label
itself must make sense out of context. Vertical rules inside a meta row are always decorative: the
text on both sides already carries the meaning.

## Responsive and content rules

Rules follow their container width and never force overflow. Labels may wrap at 320px instead of
stretching the layout, and vertical rules stretch to the height of the row they sit in. Prefer
space over a rule when the sections are already visually distinct, and keep one rule style per
page region.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-divider-color` | `--ss-color-border` | Line color for every style, including the labeled pseudo-elements. |
| `--ss-divider-space` | `--ss-space-6` | Space around the rule; for vertical rules it becomes the inline margin. |
| `--ss-divider-min-block-size` | `1.5rem` | Minimum height of a vertical rule in a meta row. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
checkout grouping and any copy that claims a payment method is available.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1692)
