---
id: switch
title: Switch
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Switch

Control an immediately applied on/off preference.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/switch-reference.html) · [CSS](reference/switch.css) · [Metadata](switch.component.json)

## Choose this component

**Use:** Binary settings with instant effect.

**Avoid:** Consent acknowledgements or choices applied only after submit.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| label | Stable setting name; do not change to On/Off. |
| checked | Current persisted setting. |
| disabled | Unavailable or saving with nearby explanation. |

## Variants, states and behavior

Off, on, focus, disabled. Reference changes locally; persistence is an adapter responsibility.

Space toggles native checkbox with role=switch. If saving fails, restore prior state and show an error.

## Accessibility

Use the checked property as the state source; label stays stable. Do not add a conflicting aria-checked value.

## Responsive and content rules

Keep setting description outside the track; never rely on position alone.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `label spacing` | `--ss-space-3` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`checkbox`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
