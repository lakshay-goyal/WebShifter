---
id: cluster
title: Cluster
type: layout
status: reference
version: 0.2.0
tags: [design-system, layouts]
---
# Cluster

Arrange a wrapping row of related items.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/cluster-reference.html) · [CSS](reference/cluster.css) · [Metadata](cluster.layout.json)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| gap | Default space 3. |
| alignment | Center by default; project CSS can set start/end. |

## Variants, states and behavior

Static layout; visual modes follow the selected theme. Interactive children keep their own states.

CSS handles arrangement; JavaScript is not required. Preserve DOM order when adapting.

## Accessibility

Use semantic landmarks and headings appropriate to the composition; these classes do not supply semantics.

## Responsive and content rules

Wrapping is part of the contract. Do not prevent wrapping just to match one screenshot.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-cluster-gap` | `--ss-space-3` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`badge`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1549)
