---
id: image
title: Responsive image
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Responsive image

Display meaningful imagery with reserved space and appropriate alternatives.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/image-reference.html) · [CSS](reference/image.css) · [Metadata](image.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product media, collection tiles, editorial banners and diagrams where the frame ratio must stay stable while the file loads.

**Avoid:** unlicensed reference images, text baked into an image, or stock photography presented as the actual product.

| Need | Variant |
| --- | --- |
| Product detail media and collection cards | `product` (default, 4:5) |
| Swatches, thumbnails and aligned grid tiles | `square` |
| Category headers and editorial banners | `wide` |
| Lookbook and lifestyle crops | `portrait` |
| Diagrams and size charts that must not crop | `data-fit="contain"` |
| Missing file, no approved photo yet | `ss-image-placeholder` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-ratio` / `ss-image--*` | `product` 4:5 (default), `square` 1:1, `wide` 16:9, `portrait` 3:4 through `--ss-image-ratio`. |
| `data-fit` / `ss-image--contain` | `cover` (default) or `contain`; `contain` shows the whole file on the placeholder fill. |
| wrapper | `.ss-image` reserves the ratio, radius, fill and clipping; the child `<img>` fills it. `img.ss-image` is also supported for existing markup. |
| `src` / `alt` | Required source and contextual alternative; decorative images use `alt=""`. |
| `width` / `height` | Intrinsic size so the browser can reserve space before CSS applies. |
| `srcset` / `sizes` / `loading` | Platform-generated renditions; lazy below the fold, eager for the lead image. |
| `ss-image-placeholder` | Sibling state that keeps the reserved box and states that the photo is not available. |
| `figcaption` | Adds context; it must not repeat the alt text. |

## Variants, states and behavior

Ratio and fit are independent props: ratio rules set `--ss-image-ratio`, the fit rule sets
`--ss-image-fit`, and the wrapper and child image read both. Because the frame ratio is reserved,
loading, `srcset` swapping and late-arriving files never move the surrounding layout. The component
has no interaction states; when an image sits inside a link or button, that control owns hover,
focus and pressed styling, and the shared focus outline must stay visible around the control.

The reference shows all four ratios, both fit values, the missing-image state, direct `img.ss-image`
use and the canonical figure with a caption. Sample files are the vault illustration, clearly
labelled; the adapter owns real rendition URLs, `srcset` generation and the fallback when a file is
missing or fails to decode.

## Accessibility

Alt text describes the useful content of the image; decorative images use an empty alt. Never place
essential wording (price, size, delivery promise) only inside the artwork or the caption. Keep
`width` and `height` attributes so assistive technology and the layout agree on the box before load.
A missing-image placeholder must be plain text, not another unrelated photograph.

## Responsive and content rules

The wrapper takes the column width and the ratio supplies the height, so nothing needs a fixed
pixel width. Choose the ratio per composition and keep one ratio per grid so tiles line up. Set
`object-position` locally when a crop would remove a defining product feature, and do not mark every
image as high priority.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-image-ratio` | `4 / 5` | Reserved aspect ratio; each `data-ratio` value sets its own. |
| `--ss-image-fit` | `cover` | `object-fit` inside the reserved box. |
| `--ss-image-radius` | `--ss-radius-card` | Corner radius of the frame and the image. |
| `--ss-image-background` | `--ss-color-surface-subtle` | Fill behind `contain` images and the missing-image placeholder. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
media uploads, rendition generation, `srcset`/`sizes`, focal points, alt text authoring and load
failure handling; record license and provenance for any third-party artwork.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1582)
