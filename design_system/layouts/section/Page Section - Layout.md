---
id: section
title: Page section
type: layout
status: reference
version: 0.3.0
tags: [design-system, layouts]
---
# Page section

Give a composed section consistent vertical rhythm and a clear heading.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/section-reference.html) · [CSS](reference/section.css) · [Metadata](section.layout.json)

[Shared reference and adoption requirements](../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| heading | Contextual hierarchy. |
| spacing | Default space 16 above and below. |

## Variants, states and behavior

Static layout; visual modes follow the selected theme. Interactive children keep their own states.

CSS handles arrangement; JavaScript is not required. Preserve DOM order when adapting.

## Accessibility

Use semantic landmarks and headings appropriate to the composition; these classes do not supply semantics.

## Responsive and content rules

Reduce spacious section rhythm in compact task interfaces. Keep internal layout independent of section spacing.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-section-padding` | `--ss-space-16` |
| `--ss-section-background` | `transparent` |

## Dependencies and adoption

`container`, `stack`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1647)
