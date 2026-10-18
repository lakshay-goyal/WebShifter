---
id: skeleton
title: Skeleton
type: component
status: reference
version: 0.2.0
tags: [design-system, feedback]
---
# Skeleton

Reserve space while actual content loads.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/skeleton-reference.html) · [CSS](reference/skeleton.css) · [Metadata](skeleton.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Predictable cards or rows with a short load.

**Avoid:** Permanent placeholders or a substitute for error and empty states.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| shape | Text lines and media block matching final layout. |
| busy | Set aria-busy on the loading region. |

## Variants, states and behavior

Loading only; replace atomically with content or a recoverable error.

Reference is static to avoid unnecessary motion. Application removes aria-busy after completion.

## Accessibility

Skeleton decoration is aria-hidden. Include one understandable loading label for the region.

## Responsive and content rules

Match expected dimensions to reduce layout shifts. Avoid fake text that assistive technology can read.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-skeleton-radius` | `--ss-radius-control` |
| `fill` | `--ss-color-surface-subtle` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1464)
