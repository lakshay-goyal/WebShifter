---
id: switch
title: Switch
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`checkbox`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1040)
