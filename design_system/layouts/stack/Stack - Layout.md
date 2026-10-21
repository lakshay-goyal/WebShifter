---
id: stack
title: Stack
type: layout
status: reference
version: 0.5.0
tags: [design-system, layouts]
---
# Stack

Arrange content vertically with a controlled gap.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/stack-reference.html) · [CSS](reference/stack.css) · [Metadata](stack.layout.json)

[Shared reference and adoption requirements](../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| gap | Shared layout gap. |
| children | Natural reading order. |

## Variants, states and behavior

Static layout; visual modes follow the selected theme. Interactive children keep their own states.

CSS handles arrangement; JavaScript is not required. Preserve DOM order when adapting.

## Accessibility

Use semantic landmarks and headings appropriate to the composition; these classes do not supply semantics.

## Responsive and content rules

Children retain natural width and text wraps. Do not reorder with CSS.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-stack-gap` | `--ss-layout-gap` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1523)
