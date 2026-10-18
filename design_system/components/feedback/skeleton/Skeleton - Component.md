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

## Choose this component

**Use:** Predictable cards or rows with a short load.

**Avoid:** Permanent placeholders or a substitute for error and empty states.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1464)
