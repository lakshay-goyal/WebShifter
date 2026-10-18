---
id: field
title: Field wrapper
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`text-input`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-810)
