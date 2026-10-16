---
id: checkbox
title: Checkbox
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Checkbox

Select independent choices or explicitly acknowledge a statement.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/checkbox-reference.html) · [CSS](reference/checkbox.css) · [Metadata](checkbox.component.json)

## Choose this component

**Use:** Filters, preferences and optional add-ons.

**Avoid:** Choosing one of mutually exclusive options.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| name / value | Independent submission value. |
| checked | Boolean; unchecked native fields are omitted. |
| indeterminate | Set DOM property for partial groups, not HTML attribute. |

## Variants, states and behavior

Unchecked, checked, focused, disabled; partial selection is supported by native indeterminate when implemented in a group.

Space toggles. Keep group selection and partial state synchronized in application code.

## Accessibility

Label expands the clickable area. Group related choices with a fieldset and legend.

## Responsive and content rules

Label text wraps next to the box; use explicit wording instead of color alone.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `--ss-choice-size` | `1.25rem` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`field`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
