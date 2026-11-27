---
id: blob
title: Blob shape
type: component
status: reference
version: 0.5.0
tags: [design-system, expressive]
---
# Blob shape

Decorative organic inline-SVG blob placed behind product cutouts, titles or stats as a colour field, with optional slow float when motion is allowed.

[Category index](../Expressive%20-%20Component%20Library.md) · [Runnable HTML](reference/blob-reference.html) · [CSS](reference/blob.css) · [Metadata](blob.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** behind a product cutout (hero, flavour/variant showcase), behind a section title or short claim, as a background accent in a layered hero.

**Avoid:** behind long text, as the only indicator of state, or more than two blobs per viewport.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-blob` | Grid wrapper; `data-shape="blob-1|blob-2|blob-3"`. |
| `.ss-blob-shape` | Inline `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false">` with the token path `shape.path.blob-n`. |
| `.ss-blob-content` | Optional real content (image with alt, title, claim) layered above the shape. |
| `data-variant` | `fill` (default) or `outline` (stroke = `--ss-illustration-stroke`). |
| `data-motion` | `none` (default) or `float`. |

## Variants, states and behavior

Float is a slow 12s rotate/scale loop that only runs inside `@media (prefers-reduced-motion: no-preference)`; the foundation reduced-motion rule also stops it. No JavaScript.

## Accessibility

- The SVG is hidden from assistive technology; content inside `.ss-blob-content` is announced normally.
- Contrast: always set `--ss-blob-ink` to the `on-feature-n` partner of the `feature-n` fill (validated at 4.5:1 in every theme and mode). For text-on-blob in your own colours, check contrast yourself.
- Forced colors: fill becomes an outline in `CanvasText`.
- Reduced motion: float disabled.

## Responsive and content rules

The blob keeps a 1:1 ratio by default and never exceeds its container. Keep content within ~78% of the blob width so edges do not clip text.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-blob-size` | `100%` | Inline size. |
| `--ss-blob-ratio` | `1` | Aspect ratio. |
| `--ss-blob-color` / `--ss-blob-ink` | `feature-1` / `on-feature-1` | Fill and content ink. |
| `--ss-blob-content-size` | `78%` | Content width. |
| `--ss-blob-duration` | `12s` | Float loop. |

## Platform counterparts

Shopify kit: used inside `LayeredMedia` (being added by the kit team; not yet shipped at the time of writing). WordPress: decorative blob option on media/group blocks (planned).

## Dependencies and adoption

Shared tokens only. Use transparent product cutouts supplied or approved by the client.
