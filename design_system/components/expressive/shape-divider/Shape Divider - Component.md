---
id: shape-divider
title: Shape divider
type: component
status: reference
version: 0.5.0
tags: [design-system, expressive]
---
# Shape divider

Organic inline-SVG section edge (wave, drip, zigzag, curve, slant, scallop) that hands one colour block to the next.

[Category index](../Expressive%20-%20Component%20Library.md) · [Runnable HTML](reference/shape-divider-reference.html) · [CSS](reference/shape-divider.css) · [Metadata](shape-divider.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** between two full-bleed colour sections (hero → benefits band, product rail → testimonials, content → footer).

**Avoid:** inside cards, between two sections of the same colour, or more than one shape family per page (pick the theme's `semantic.shape.divider`).

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| wrapper | `<div class="ss-shape-divider" data-shape="…" aria-hidden="true">` containing one inline `<svg viewBox="0 0 1200 120" preserveAspectRatio="none" focusable="false" aria-hidden="true">`. |
| path | Copy the `d` from tokens `shape.path.<shape>` (also emitted as `--ss-shape-path-<shape>` strings for adapters). Paths fill **below** the edge. |
| `color` | Next section colour (SVG fill uses `currentColor`). |
| `--ss-shape-divider-from` | Previous section colour behind the SVG. |
| `data-flip` / `data-mirror` | Vertical flip for top edges (drip); horizontal mirror for rhythm. |
| `data-size` | `s` 1.5rem · `m` 3rem · `l` 5rem · `xl` 7.5rem; default `--ss-shape-divider-height` from the theme. |

## Variants, states and behavior

Pure decoration: no JavaScript, no motion, no focusable content. `preserveAspectRatio="none"` stretches the edge to any width, so 320px and ultra-wide layouts need no extra art. Place the divider as the last child of the upper section or between sections with zero margin.

## Accessibility

- Hidden from assistive technology (`aria-hidden`, `focusable="false"`); it never carries meaning.
- Contrast: the edge is non-text; text above and below keeps its own validated `feature-n`/`on-feature-n` pair.
- Forced colors: the divider is removed (`display:none`) so system colours stay coherent.
- Reduced motion: not applicable (static).

## Responsive and content rules

Height is fixed in rem, width is fluid. Keep at least `--ss-space-6` of section padding between text and the edge so wave peaks never touch copy.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-shape-divider-size` | `--ss-shape-divider-height` | Edge height. |
| `--ss-shape-divider-from` | `transparent` | Previous section colour. |
| `--ss-shape-divider-color` | `currentColor` | Fill colour. |

Theme knobs: `semantic.shape.divider-height`, `semantic.shape.divider` (keyword naming the theme's preferred shape).

## Platform counterparts

Shopify kit: `ShapeDivider` (being added to `packages/components` by the kit team; not yet shipped at the time of writing). WordPress: a shape-divider block (planned). Both should take `shape`, `flip`, `size` and the two colours, and render the same token path data.

## Dependencies and adoption

Shared tokens only. Use with full-bleed `section` layouts and the colour-block roles `semantic.color.feature-1…4`.
