---
id: container
title: Container
type: layout
status: reference
version: 0.2.0
tags: [design-system, layouts]
---
# Container

Constrain page width while preserving a consistent fluid gutter.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/container-reference.html) · [CSS](reference/container.css) · [Metadata](container.layout.json)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| max | Shared content width; override with reading width for prose. |
| gutter | Fluid edge padding. |

## Variants, states and behavior

Static layout; visual modes follow the selected theme. Interactive children keep their own states.

CSS handles arrangement; JavaScript is not required. Preserve DOM order when adapting.

## Accessibility

Use semantic landmarks and headings appropriate to the composition; these classes do not supply semantics.

## Responsive and content rules

Keep gutters at 320px and test content that exceeds intrinsic width.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-container-max` | `--ss-layout-content` |
| `gutter` | `--ss-layout-gutter` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1509)
