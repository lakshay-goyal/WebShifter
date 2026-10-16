---
id: disclosure-nav
title: Disclosure navigation
type: component
status: reference
version: 0.1.0
tags: [design-system, navigation]
---
# Disclosure navigation

Reveal a small group of navigation links.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/disclosure-nav-reference.html) · [CSS](reference/disclosure-nav.css) · [Metadata](disclosure-nav.component.json)

## Choose this component

**Use:** Mobile navigation or grouped site destinations.

**Avoid:** Application command menus requiring menuitem keyboard behavior.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| summary | Visible group name. |
| links | Real destinations in ordinary list markup. |

## Variants, states and behavior

Closed, open and focused. Uses native details/summary disclosure.

Enter/Space on summary opens and closes. The reference closes on Escape and returns focus to summary; link activation navigates normally.

## Accessibility

Use ordinary navigation links rather than role=menu. Native details owns expanded state; do not set a second aria-expanded source.

## Responsive and content rules

Panel stays in normal document flow, making small viewport behavior predictable. Positioning it over content requires additional overlap testing.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-disclosure-padding` | `--ss-space-4` |
| `panel background` | `--ss-color-surface-subtle` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [disclosure-nav.js](reference/disclosure-nav.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [WAI disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/). Agency styling and composition are local decisions.
