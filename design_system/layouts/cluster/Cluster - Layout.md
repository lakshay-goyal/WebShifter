---
id: cluster
title: Cluster
type: layout
status: reference
version: 0.3.0
tags: [design-system, layouts]
---
# Cluster

Arrange a wrapping row of related items.

[Category index](../Layouts%20-%20Library.md) · [Runnable HTML](reference/cluster-reference.html) · [CSS](reference/cluster.css) · [Metadata](cluster.layout.json)

[Shared reference and adoption requirements](../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Composition across public sites and application surfaces.

**Avoid:** Using layout primitives to change semantic reading order.

## Anatomy and inputs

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

## Dependencies and adoption

`badge`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=4-1549)
