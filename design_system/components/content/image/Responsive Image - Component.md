---
id: image
title: Responsive image
type: component
status: reference
version: 0.4.0
tags: [design-system, content]
---
# Responsive image

Display meaningful imagery with reserved space and appropriate alternatives.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/image-reference.html) · [CSS](reference/image.css) · [Metadata](image.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product media, collection tiles, campaign banners, video posters and diagrams where the frame ratio must stay stable while the file loads.

**Avoid:** unlicensed reference images, text baked into an image, or stock photography presented as the actual product.

| Need | Variant | Typical commerce use |
| --- | --- | --- |
| Product detail media and collection cards | `product` (default, 4:3) | lead image of a product page |
| Swatches, thumbnails and aligned grid tiles | `square` (1:1) | variant swatches, collection grid |
| Fashion crops and lookbook tiles | `portrait` (4:5) | editorial collection tile |
| Category headers and editorial banners | `wide` (16:9) | campaign banner |
| Poster frame of a product video | `video` (16:9) | video poster beside a play control |
| File that keeps its own proportions | `free` | diagrams that must not be cropped |
| Diagrams and size charts that must not crop | `data-fit="contain"` | size chart, care diagram |
| Square, tight or rounded corners | `data-radius="none|sm|md|lg"` | swatch rows, editorial frames |
| Product media that answers a hover | `data-zoom` | product grids and gallery leads |
| Missing file, no approved photo yet | `ss-image-missing` | "Product photo coming soon" |

The `product` frame is **4:3** and is the default for both the component and the product card, so
product grids line up. A 4:5 fashion crop is now the `portrait` value; a project that still wants the
old 4:5 product frame sets `--ss-image-ratio-product:4 / 5`, and the old 3:4 portrait frame stays
available through `--ss-image-ratio-portrait:3 / 4`. No class or attribute name was removed.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-ratio` / `ss-image--*` | `product` 4:3 (default), `square` 1:1, `portrait` 4:5, `wide` 16:9, `video` 16:9 poster, `free` (no reserved ratio), all through `--ss-image-ratio`. |
| `data-fit` / `ss-image--contain` | `cover` (default) or `contain`; `contain` shows the whole file on the placeholder fill. |
| `data-radius` / `ss-image--radius-*` | `lg` (theme card radius, default), `md` (control radius), `sm` (small radius), `none`. |
| `data-zoom` / `ss-image--zoom` | Scales the child file inside the fixed frame on hover and `:focus-within`; transform transition only. |
| wrapper | `.ss-image` reserves the ratio, radius, fill and clipping; the child `<img>` fills it. `img.ss-image` is also supported for existing markup. |
| `src` / `alt` | Required source and contextual alternative; decorative images use `alt=""`. |
| `width` / `height` | Intrinsic size so the browser can reserve space before CSS applies. |
| `srcset` / `sizes` / `loading` | Platform-generated renditions; lazy below the fold, eager for the lead image only. |
| `ss-image-missing` / `ss-image-placeholder` | Fallback panel that keeps the reserved frame and states that the photo is not available; the icon is optional and decorative. |
| `figcaption` | Adds context; it must not repeat the alt text. |

## Variants, states and behavior

Ratio, fit, radius and zoom are independent: the ratio and radius rules set `--ss-image-ratio` and
`--ss-image-radius`, fit sets `--ss-image-fit`, and the wrapper and child image read all of them with
theme fallbacks. Because the frame ratio is reserved, loading, `srcset` swapping and late-arriving
files never move the surrounding layout.

States are documented rather than styled by the component: **loading** is the reserved frame with the
subtle fill (optionally the skeleton component), **loaded** is the file covering or contained by the
frame, and **missing** is the `ss-image-missing` panel or a plain-text caption. `data-zoom` is the
component's only interaction, and it uses a transform transition, so the foundation removes it under
`prefers-reduced-motion` and the interaction is never the only cue for anything.

The reference shows all six ratios, both fit values, the four radius steps, zoom, the missing panel,
direct `img.ss-image` use, four commerce compositions and the canonical figure with a caption. Sample
files are the vault illustration, clearly labelled; the adapter owns real rendition URLs, `srcset`
generation and the fallback when a file is missing or fails to decode.

## Accessibility

Alt text describes the useful content of the image; decorative images use an empty alt — never a
keyword list. Never place essential wording (price, size, delivery promise) only inside the artwork or
the caption, and pass text through real HTML rather than baking it into the file. Keep `width` and
`height` so assistive technology and the layout agree on the box before load. A missing-image
placeholder must be plain text, not another unrelated photograph, and `ss-image-missing` should be
`aria-hidden` only when the whole frame is decorative. A zoom is decorative reinforcement: product
links and gallery controls own focus, and the shared focus outline stays visible around them.

## Responsive and content rules

The wrapper takes the column width and the ratio supplies the height, so nothing needs a fixed pixel
width. Choose the ratio per composition and keep one ratio per grid so tiles line up, set
`--ss-image-position` locally when a crop would remove a defining product feature, and do not mark
every image as high priority. Prefer the smallest rendition that stays sharp, keep the reserved frame
even when a file is missing, and use `data-ratio="free"` only where the layout can absorb late height.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-image-ratio` | `4 / 3` | Reserved aspect ratio; every `data-ratio` value sets its own. |
| `--ss-image-ratio-product` / `-square` / `-portrait` / `-wide` / `-video` | `4 / 3` / `1 / 1` / `4 / 5` / `16 / 9` / `16 / 9` | The ratio behind each named frame; `free` sets `auto`. |
| `--ss-image-fit` | `cover` | `object-fit` inside the reserved box. |
| `--ss-image-position` | `center` | `object-position` crop anchor. |
| `--ss-image-radius` | `--ss-radius-card` | Corner radius of the frame and the image. |
| `--ss-image-radius-none` / `-sm` / `-md` / `-lg` | `--ss-radius-none` / `--ss-radius-small` / `--ss-radius-control` / `--ss-radius-card` | Radius behind each `data-radius` step. |
| `--ss-image-background` | `--ss-color-surface-subtle` | Fill behind `contain` images and the missing panel. |
| `--ss-image-missing-border-color` | `--ss-color-border` | Dashed edge of the `ss-image-missing` panel. |
| `--ss-image-zoom-scale` | `1.06` | Scale applied on hover or focus inside. |
| `--ss-image-zoom-duration` | `--ss-duration-normal` | Zoom transition duration. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependencies. The platform adapter owns
media uploads, rendition generation, `srcset`/`sizes`, focal points, alt text authoring and load
failure handling; record license and provenance for any third-party artwork. When a product has no
approved media yet, show the missing panel rather than a substitute image.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1582)
