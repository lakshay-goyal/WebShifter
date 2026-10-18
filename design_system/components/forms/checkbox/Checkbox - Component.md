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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Filters, preferences and optional add-ons.

**Avoid:** Choosing one of mutually exclusive options.

## Anatomy and inputs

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

## Dependencies and adoption

`field`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-932)
