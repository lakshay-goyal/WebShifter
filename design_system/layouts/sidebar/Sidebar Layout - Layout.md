---
id: sidebar
title: Sidebar layout
type: layout
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`card`

Copy this reference with its dependency closure using [the agent workflow](../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
