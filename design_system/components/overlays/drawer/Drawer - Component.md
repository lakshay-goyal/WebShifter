---
id: drawer
title: Drawer
type: component
status: reference
version: 0.1.0
tags: [design-system, overlays]
---
# Drawer

Use a side-aligned modal for a short contextual task.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/drawer-reference.html) · [CSS](reference/drawer.css) · [Metadata](drawer.component.json)

## Choose this component

**Use:** Cart review and filters on constrained screens.

**Avoid:** Permanent sidebar navigation or nested modal workflows.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| title / close | Same requirements as dialog. |
| side | Logical inline-end by default. |
| content | Short task with intentional focus target. |

## Variants, states and behavior

Closed and open. Drawer reuses the native dialog lifecycle and modal semantics.

Call showModal; close through the button or Escape. Reference has its own behavior script so it runs independently. Do not load dialog and drawer scripts against the same trigger twice.

## Accessibility

Initial focus enters the close control and returns to opener after close. A drawer is still a labelled modal, not an offscreen generic div.

## Responsive and content rules

At narrow widths it can fill most of the screen; internal content scrolls and the close control stays reachable.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-drawer-width` | `28rem` |
| `border / surface` | `--ss-color-border / --ss-color-surface` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`dialog`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [drawer.js](reference/drawer.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [Native dialog lifecycle](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog). Agency styling and composition are local decisions.
