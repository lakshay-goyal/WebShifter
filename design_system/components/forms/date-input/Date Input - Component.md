---
id: date-input
title: Date input
type: component
status: reference
version: 0.2.0
tags: [design-system, forms]
---
# Date input

Collect a calendar date using native browser controls.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/date-input-reference.html) · [CSS](reference/date-input.css) · [Metadata](date-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Delivery dates, birthdays and date filters.

**Avoid:** Time instants or complex appointment scheduling.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| value | ISO yyyy-mm-dd for the control. |
| min / max | Valid date bounds, explained to users. |
| name | Stable field key. |

## Variants, states and behavior

Empty, populated, invalid, focused and disabled. Picker appearance varies by browser.

Keep date-only values distinct from UTC timestamps. Server validates availability and business rules.

## Accessibility

Use a label and format guidance when needed. Preserve browser keyboard and picker controls.

## Responsive and content rules

Confirm supported locale and browser behavior. Offer an accessible typed alternative when native support is insufficient.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `shape / typography` | `Shared input tokens` |

## Dependencies and adoption

`text-input`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1114)
