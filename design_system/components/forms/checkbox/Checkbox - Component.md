---
id: checkbox
title: Checkbox
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`field`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-932)
