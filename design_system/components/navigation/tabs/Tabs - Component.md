---
id: tabs
title: Tabs
type: component
status: reference
version: 0.2.0
tags: [design-system, navigation]
---
# Tabs

Switch among peer content panels within the same page.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/tabs-reference.html) · [CSS](reference/tabs.css) · [Metadata](tabs.component.json)

## Choose this component

**Use:** Product details, specifications and related local views.

**Avoid:** Primary navigation or content that must all be printed/read at once.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| tabs / panels | One-to-one ID relationships. |
| selected | Exactly one active tab after initialization. |
| orientation | Horizontal reference; add vertical behavior explicitly. |

## Variants, states and behavior

Inactive, selected, focused. Reference uses manual activation and progressively enhances visible panels.

Left/Right, Home/End move focus; Enter/Space activates. Tab leaves the tab list for the panel. Click activates directly.

## Accessibility

JavaScript applies tablist/tab/tabpanel roles and roving tabindex. aria-controls and aria-labelledby preserve relationships. No-JS panels remain visible.

## Responsive and content rules

Wrap labels rather than truncate. When changing to vertical composition, implement Up/Down and aria-orientation together.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-tab-radius` | `--ss-radius-control` |
| `selected background` | `--ss-color-accent-subtle` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [tabs.js](reference/tabs.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [WAI-ARIA tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/). Agency styling and composition are local decisions.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1250)
