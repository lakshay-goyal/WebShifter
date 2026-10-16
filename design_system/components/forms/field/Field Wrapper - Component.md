---
id: field
title: Field wrapper
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Field wrapper

Group a control with its label, help text and validation message.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/field-reference.html) · [CSS](reference/field.css) · [Metadata](field.component.json)

## Choose this component

**Use:** Every data entry control.

**Avoid:** Using a placeholder as the label.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| label / for | Required; ID unique per instance. |
| description | Optional guidance before entry. |
| error | Specific corrective message linked with aria-describedby. |
| required | Native required plus visible wording. |

## Variants, states and behavior

Default, required, invalid and disabled. Error text appears alongside the control; the shell itself does not validate.

On failed submit, preserve entered values and identify the failing controls. On async validation, suppress stale results.

## Accessibility

Label points to the input. aria-invalid=true marks an error; aria-describedby includes both help and error IDs when needed.

## Responsive and content rules

Labels and messages wrap above the input. Do not squeeze labels into a fixed left column on narrow screens.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-field-gap` | `--ss-space-2` |
| `error color` | `--ss-color-danger` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`text-input`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
