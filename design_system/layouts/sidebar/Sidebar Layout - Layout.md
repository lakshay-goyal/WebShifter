---
id: sidebar
title: Sidebar layout
type: layout
status: reference
version: 0.2.0
tags: [design-system, layouts]
---
# Sidebar layout

Place secondary content next to a primary region with natural wrapping.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/sidebar-reference.html) · [CSS](reference/sidebar.css) · [Metadata](sidebar.layout.json)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| sidebar basis | Shared sidebar width. |
| primary | Main content follows in DOM order. |

## Variants, states and behavior

Static layout; visual modes follow the selected theme. Interactive children keep their own states.

CSS handles arrangement; JavaScript is not required. Preserve DOM order when adapting.

## Accessibility

Use semantic landmarks and headings appropriate to the composition; these classes do not supply semantics.

## Responsive and content rules

Columns wrap by available content space; an aside should not precede crucial task context on mobile.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `sidebar width` | `--ss-layout-sidebar` |
| `gap` | `--ss-layout-gap` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`card`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1613)
