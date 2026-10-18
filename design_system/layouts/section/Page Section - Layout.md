---
id: section
title: Page section
type: layout
status: reference
version: 0.2.0
tags: [design-system, layouts]
---
# Page section

Give a composed section consistent vertical rhythm and a clear heading.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/section-reference.html) · [CSS](reference/section.css) · [Metadata](section.layout.json)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`container`, `stack`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1647)
