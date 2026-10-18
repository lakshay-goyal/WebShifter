---
id: image
title: Responsive image
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Responsive image

Display meaningful imagery with reserved space and appropriate alternatives.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/image-reference.html) · [CSS](reference/image.css) · [Metadata](image.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Product, editorial and brand imagery.

**Avoid:** Unlicensed reference images or text baked into images.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| src / alt | Required source and contextual alternative. |
| width / height | Intrinsic ratio to reserve layout. |
| srcset / sizes | Platform-generated renditions when available. |
| loading | Lazy below the fold; eager for critical lead images. |

## Variants, states and behavior

Loaded, missing and failed. The sample asset is a local illustration; production needs intentional fallback handling.

Browser handles responsive selection and loading. Do not mark every image high priority.

## Accessibility

Alt describes useful content; decorative images use empty alt. Caption adds context rather than repeating alt.

## Responsive and content rules

Set aspect ratio and object-position per composition. Avoid cropping defining product features.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-image-ratio` | `4 / 3` |
| `--ss-image-fit` | `cover` |
| `--ss-image-radius` | `--ss-radius-card` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1582)
