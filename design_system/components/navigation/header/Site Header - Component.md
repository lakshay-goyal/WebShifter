---
id: header
title: Site header
type: component
status: reference
version: 0.1.0
tags: [design-system, navigation]
---
# Site header

Provide site identity and primary navigation.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/header-reference.html) · [CSS](reference/header.css) · [Metadata](header.component.json)

## Choose this component

**Use:** Storefronts, agency sites and public applications.

**Avoid:** Treating a dense application command bar as the same composition.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| brand | Text or logo link to the site home. |
| navigation | Small set of destination links. |
| actions | Optional account/cart links. |

## Variants, states and behavior

Desktop expanded and mobile wrapped in this reference. Add disclosure navigation when collapse is needed.

Links navigate normally. The header reference uses wrapping rather than a hidden mobile menu, so it works without JavaScript.

## Accessibility

Use a named nav landmark and text alternative for a linked logo. Skip link precedes repeated navigation.

## Responsive and content rules

Wrap navigation at natural content widths. Never hide essential actions simply to fit a row.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-header-padding` | `--ss-space-4` |
| `border` | `--ss-color-border` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`cluster`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
