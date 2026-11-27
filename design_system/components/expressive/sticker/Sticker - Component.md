---
id: sticker
title: Sticker
type: component
status: reference
version: 0.5.0
tags: [design-system, expressive]
---
# Sticker

Tilted promo sticker (pill, circle or starburst) for short merchandising flags like Limited edition or New, using the sticker colour pair and theme tilt.

[Category index](../Expressive%20-%20Component%20Library.md) · [Runnable HTML](reference/sticker-reference.html) · [CSS](reference/sticker.css) · [Metadata](sticker.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** one playful flag per product tile or hero ("Limited edition", "New", "Vegan"), a claim callout next to a cutout.

**Avoid:** status that needs a semantic tone (use `badge`), long sentences, discount amounts that are not also stated in the price, more than one sticker per tile.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-sticker` | Inline element with real text; `data-variant="pill|circle|burst"`. |
| `.ss-sticker-burst` | Inline SVG starburst (`aria-hidden`, `focusable="false"`) behind the label. |
| `.ss-sticker-label` | Required in `burst`; a solid disc in the sticker colour carrying the text. |
| `data-position` | `top-start` / `top-end` inside a `.ss-sticker-anchor` (e.g. product media). |

## Variants, states and behavior

Static; no JavaScript. Rotation comes from `--ss-rotate-sticker` (a unitless degree token), so calm themes tilt slightly and furniture-warm not at all. Long labels wrap rather than overflow.

## Accessibility

- Text is real text in reading order; it is never the only place an essential fact appears (repeat price, stock or offer terms in the product content).
- Contrast: `sticker`/`on-sticker` is validated at 4.5:1 in every theme and mode. The burst label sits on a solid disc, so automated checks measure the true background.
- Do not use `role="status"` or live regions; stickers are not announcements.
- Forced colors: a `CanvasText` border keeps the shape visible.
- Reduced motion: not applicable (static rotation is not motion).

## Responsive and content rules

1–3 words. Circle and burst default to 5.5rem / 6.5rem; scale down to 4.5rem on product tiles. Rotation can push corners outside the box; keep `--ss-space-3` clearance from container edges.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-sticker-background` / `--ss-sticker-color` | `sticker` / `on-sticker` | Paint; keep them a checked pair. |
| `--ss-sticker-rotate` | `--ss-rotate-sticker` | Tilt (number, degrees). |
| `--ss-sticker-radius` | `--ss-radius-sticker` | Pill radius. |
| `--ss-sticker-size` | `5.5rem` / `6.5rem` | Circle / burst diameter. |
| `--ss-sticker-font-size` | `--ss-type-small` | Label size. |

## Platform counterparts

Shopify kit: `Sticker` (being added to `packages/components` by the kit team; not yet shipped at the time of writing). WordPress: sticker block style / product-card slot (planned). Map `variant` and `position` 1:1.

## Dependencies and adoption

Shared tokens only. The adapter supplies real campaign wording and decides eligibility (for example, "Limited edition" only for genuinely limited SKUs).
