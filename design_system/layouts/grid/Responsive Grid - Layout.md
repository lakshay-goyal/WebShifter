---
id: grid
title: Responsive grid
type: layout
status: reference
version: 0.2.0
tags: [design-system, layouts]
---
# Responsive grid

Create a content-driven grid without tying it to a framework.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/grid-reference.html) · [CSS](reference/grid.css) · [Metadata](grid.layout.json)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| minimum column | Default 16rem; choose based on content. |
| gap | Shared layout gap. |

## Variants, states and behavior

Static layout; visual modes follow the selected theme. Interactive children keep their own states.

CSS handles arrangement; JavaScript is not required. Preserve DOM order when adapting.

## Accessibility

Use semantic landmarks and headings appropriate to the composition; these classes do not supply semantics.

## Responsive and content rules

min(100%, minimum) prevents a single column from forcing horizontal overflow.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-grid-min` | `16rem` |
| `--ss-grid-gap` | `--ss-layout-gap` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`card`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1573)
