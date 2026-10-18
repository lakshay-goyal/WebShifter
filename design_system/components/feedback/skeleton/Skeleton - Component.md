---
id: skeleton
title: Skeleton
type: component
status: reference
version: 0.3.0
tags: [design-system, feedback]
---
# Skeleton

Reserve space while actual content loads.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/skeleton-reference.html) · [CSS](reference/skeleton.css) · [Metadata](skeleton.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a short, predictable load — collection grids, search results, order rows, the first paint of a product detail page.

**Avoid:** anything longer than a couple of seconds, unknown payloads that will change shape, and any situation that may end in an error or an empty result.

| Need | Variant |
| --- | --- |
| Collection or search grid card | `product` |
| Account, cart or search result row | `row` |
| Product detail page before hero, heading and price | `detail` |
| Something else | no variant: arrange `.ss-skeleton-media`, `.ss-skeleton-line` and `.ss-skeleton-block` yourself |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-skeleton--product\|row\|detail` | Layout preset; `product` also gives the media a 4:5 ratio, `row` an avatar circle with two lines, `detail` a 16:9 hero. |
| `.ss-skeleton-media` | Media placeholder with an aspect ratio; radius from `--ss-skeleton-media-radius`. |
| `.ss-skeleton-line` | Text line; `data-width` sets `full`, `long`, `medium`, `short` or `tiny`, `data-size="heading"` raises it to heading height. |
| `.ss-skeleton-block` | Block placeholder such as a button; same `data-width` steps, default height `--ss-control-height`. |
| `aria-busy="true"` | On the loading region that contains the skeleton, cleared when the data renders. |
| loading label | One understandable visible label such as "Loading product…"; the skeleton itself is `aria-hidden="true"`. |

## Variants, states and behavior

Every part shares one fill derived from `color-mix(in srgb, var(--ss-color-surface-subtle) 70%, var(--ss-color-border))`
so the placeholder is visible on canvas, surface and subtle fills in all four brand and mode combinations.
The shimmer is a `background-image` gradient animated on `background-position`, declared inside
`prefers-reduced-motion: no-preference` only. Under reduced motion — and in the foundation's global
reduced-motion rule — the parts render as flat placeholders that still read as reserved space.

Loading is the only state the component owns; there is no hover, focus or disabled state and nothing
interactive inside it. The reference also shows the width steps, a static reduced-motion preview, the
`aria-busy` loading region and the swap rule.

Applications replace the skeleton with content in one commit, keep the outer dimensions stable to avoid
layout shift, and clear `aria-busy` only after the authoritative data is on screen. If the request fails,
switch to an empty state or an alert — a skeleton that stays forever claims that loading is still working.

## Accessibility

The skeleton is decoration: mark the parts `aria-hidden="true"` and give the surrounding region
`aria-busy="true"` plus one visible label. Never put live text, numbers or controls inside the placeholder,
because assistive technology would read fabricated values. Because the animation is optional, no meaning is
carried by motion, and content does not shift when the shimmer stops.

## Responsive and content rules

Copy the final layout: the same number of lines, the same media ratio, the same gap. `data-width` steps keep
the placeholder from looking like a bar chart, and unbroken values stay inside the region because every part
is capped by its parent width. Skeleton size should follow the device density, not the viewport, so a
compact layout gets shorter placeholders. One skeleton per awaited region; do not nest them.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-skeleton-radius` | `--ss-radius-control` | Corner radius of lines and blocks. |
| `--ss-skeleton-background` | `color-mix(in srgb, var(--ss-color-surface-subtle) 70%, var(--ss-color-border))` | Placeholder fill for every part. |
| `--ss-skeleton-highlight` | `rgb(255 255 255 / .35)` | Sheen band of the shimmer; ignored when motion is reduced. |
| `--ss-skeleton-gap` | `--ss-component-skeleton-gap` | Space between the placeholder parts. |
| `--ss-skeleton-media-radius` | `--ss-radius-card` | Corner radius of the media block. |
| `--ss-skeleton-line-height` | `0.9rem` | Height of a text line. |
| `--ss-skeleton-heading-height` | `1.5rem` | Height of a heading line. |
| `--ss-skeleton-block-height` | `--ss-control-height` | Height of a block placeholder such as a button. |
| `--ss-skeleton-item-inline-size` | `60%` | Line or block width, set by `data-width` for the shared steps. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependency IDs. The platform adapter owns the
request lifecycle, the swap timing, `aria-busy`, telemetry and the decision between skeleton, empty state
and error state.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1464)
