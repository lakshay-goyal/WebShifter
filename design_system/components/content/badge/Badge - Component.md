---
id: badge
title: Badge
type: component
status: reference
version: 0.5.0
tags: [design-system, content, commerce]
---
# Badge

Attach a short status, category or count to an item.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/badge-reference.html) · [CSS](reference/badge.css) · [Metadata](badge.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product flags ("20% off", "Bestseller"), stock and order status, delivery chips, cart and wishlist counts, rating chips.

**Avoid:** sentences (use `alert`), buttons (use `button`), and more than two flags on one product image.

| Need | Variant | Tone |
| --- | --- | --- |
| Default status or category | `soft` | `neutral` |
| One loud flag on product media | `solid` | `sale`, `info` |
| Quiet metadata beside a title | `outline` | any |
| Numeric bubble for carts and wishlists | `count` | `sale` (default), `success` |
| Stock warning / availability | `soft` or `outline` | `warning`, `success`, `danger` |
| Rating chip | `soft` or `outline` | `rating` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-badge--*` | `soft` (default), `solid`, `outline`, `count`. |
| `data-tone` / `ss-badge--*` | `neutral` (default), `info`, `success`, `warning`, `danger`, `sale`, `rating`. |
| `data-size` / `ss-badge--*` | `md` default (0.875rem), `sm` 0.75rem, `xs` 0.6875rem for media corners. |
| `data-shape` / `ss-badge--*` | `pill` (default), `square` (tag), `circle` (numeric bubble). |
| label | 1–3 words; wraps at 320px instead of stretching the layout. |
| `.ss-badge-dot` | Decorative status dot; always repeated by the label. |
| `.ss-badge-icon` | Optional 1em leading icon (check, star); decorative. |
| `aria-label` | Required when the badge is a lone number (count on an icon). |
| `.ss-badge-stack` | Positioned stack helper for product-media flags (top-start). |

## Variants, states and behavior

Tone rules set ink and subtle-fill variables; appearance variants map them to paint; sizes and shapes scale geometry. `solid` uses the tone as fill with the surface color as ink — every brand/mode combination is contrast-checked by the build.

Badges are static text; they do not animate and never carry hover-only meaning. Count badges update live inside the header composition: hide at zero, cap the visible number at "99+", and repeat the count in the accessible name of the control that owns them.

## Accessibility

Badges are inline text in the accessibility tree — keep wording meaningful without color ("Payment pending", not just an amber dot). Do not use `role="status"` on a decorative flag. Color is never the only difference between tones: pair `danger` and `sale` flags with distinct wording.

## Responsive and content rules

Long localized labels wrap; `overflow-wrap:anywhere` prevents 320px overflow. Keep one shape and at most one `solid` badge per grid tile. On product media the stack order is: out-of-stock overlay → sale → new → low stock.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-badge-radius` | `--ss-radius-pill` | Pill, square or circle radius. |
| `--ss-badge-background` / `--ss-badge-color` | tone defaults | Fill and label color. |
| `--ss-badge-border-color` | `transparent` | Border; outline uses currentColor. |
| `--ss-badge-font-size` / `--ss-badge-font-weight` | component tokens | Label typography. |
| `--ss-badge-padding-x` / `--ss-badge-padding-y` | `--ss-space-2` / `--ss-space-1` | Inline and block padding. |
| `--ss-badge-count-size` | `1.25rem` | Count and circle bubble diameter. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. Positioned count bubbles over icon controls are provided by `icon-button` as `.ss-icon-button-badge`. The adapter owns real discount percentages, stock counts and order states.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1530)
