---
id: display-heading
title: Display heading
type: component
status: reference
version: 0.5.0
tags: [design-system, expressive]
---
# Display heading

Oversized, art-directed display type for heroes and section openers, sized from the theme display scale instead of the capped h1.

[Category index](../Expressive%20-%20Component%20Library.md) · [Runnable HTML](reference/display-heading-reference.html) · [CSS](reference/display-heading.css) · [Metadata](display-heading.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** one statement headline per hero or campaign scene, a brand-name lockup, a section opener in an art-directed page.

**Avoid:** body headings, product titles in grids, more than one display heading per viewport, and sentences longer than about eight words.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| element | The adopter chooses the real `h1`/`h2`/`h3`; the class never changes semantics. One `h1` per page. |
| `.ss-display` | Foundation role: `--ss-font-display`, weight, leading, tracking (em) and transform from the theme. Outranks the foundation `h1` clamp. |
| `data-size` | `hero` (default, `--ss-display-hero`), `feature`, `section`. Themes map these to `display.s`…`display.2xl` (2rem–12rem clamps). |
| `data-variant` | `stacked` (default), `outline`, `word-over-media`. |
| `.ss-display-heading-line` | Visual line inside one heading; keep the sentence readable when lines are joined. |
| `.ss-display-heading-accent` | One accent line or word in `--ss-color-action` (passes 4.5:1 on surface in every theme). |
| `.ss-display-heading-outline` | One outlined word; falls back to solid ink without `-webkit-text-stroke` and in forced colors. |
| `.ss-display-heading-media` / `-band` | Image plus heading on a solid `inverse` band. |

## Variants, states and behavior

Static type, no JavaScript and no motion. Long words wrap with `overflow-wrap:break-word` and `text-wrap:balance`, so 320px never overflows; prefer shorter copy over smaller type. Uppercase comes from `--ss-display-transform` (bold-dtc), not from the source text, so screen readers do not spell words.

## Accessibility

- Contrast: solid ink uses `text`/`action` on surface/canvas (validated). Over media, the band uses the validated `on-inverse`/`inverse` pair — never place display type directly on photography.
- Outline words are decorative emphasis only; the word is still real text. Forced colors restores solid `CanvasText`.
- Assistive technology hears one heading; line spans add no extra pauses or roles.
- Reduced motion: not applicable (static).

## Responsive and content rules

Sizes are `clamp()` values from tokens, so no breakpoints are required. Keep hero copy to 2–4 short lines. Localized copy can be 30% longer; test 320px and 200% zoom.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-display-size` | `--ss-display-hero` | Font size; `data-size` sets it. |
| `--ss-display-heading-color` | `inherit` | Ink. |
| `--ss-display-heading-accent` | `--ss-color-action` | Accent line ink. |
| `--ss-display-heading-stroke` | `--ss-color-text` | Outline stroke. |
| `--ss-display-heading-indent` | `min(1.2em, 12vw)` | Stacked indent. |

Theme knobs: `semantic.font.display`, `semantic.display.*` (hero/feature/section/weight/leading/tracking/transform).

## Platform counterparts

Shopify kit: `DisplayHeading` (being added to `packages/components` by the kit team; not yet shipped at the time of writing). WordPress: a display-heading block style in `modules/components` (planned). Both should map `size` and `variant` 1:1 to the values above.

## Dependencies and adoption

Shared tokens, the foundation `.ss-display` role and `image` for the media variant. Load the licensed display face in the project; the token stacks fall back to system fonts.
