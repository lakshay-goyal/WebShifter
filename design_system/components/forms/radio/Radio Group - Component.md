---
id: radio
title: Radio group
type: component
status: reference
version: 0.2.0
tags: [design-system, forms]
---
# Radio group

Select exactly one option from a visible set.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/radio-reference.html) · [CSS](reference/radio.css) · [Metadata](radio.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Plans, delivery methods and short variant lists.

**Avoid:** Independent choices or very long lists.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| name | Shared across one group, unique between groups. |
| value / checked | One default only when genuinely valid. |
| legend | Required group question. |

## Variants, states and behavior

Unselected, selected, focused, disabled. Include an explicit “None” choice when clearing is allowed.

Native arrows move through the same-name group; Space selects. Do not replace native behavior with click-only divs.

## Accessibility

Use fieldset/legend and a label on every input.

## Responsive and content rules

Stack choices on mobile. Put prices and secondary details in the label without nesting links.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `spacing` | `--ss-space-3` |

## Dependencies and adoption

`checkbox`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-994)
