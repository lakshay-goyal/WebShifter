---
id: container
title: Container
type: layout
status: reference
version: 0.3.0
tags: [design-system, layouts]
---
# Container

Constrain page width while preserving a consistent fluid gutter.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/container-reference.html) · [CSS](reference/container.css) · [Metadata](container.layout.json)

[Shared reference and adoption requirements](../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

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

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1509)
