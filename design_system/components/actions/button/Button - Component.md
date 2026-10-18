---
id: button
title: Button
type: component
status: reference
version: 0.2.0
tags: [design-system, actions]
---
# Button

Trigger one clearly named action.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/button-reference.html) · [CSS](reference/button.css) · [Metadata](button.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Submitting forms, saving settings and opening dialogs.

**Avoid:** Navigation; use a link with a real destination.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| label | Required action verb; text may wrap. |
| type | button by default; submit only inside a real form. |
| variant / size | primary, secondary, danger; small or default. |
| disabled / busy | Native disabled for unavailable; aria-busy while processing. |

## Variants, states and behavior

Primary emphasizes the main action. Secondary supports alternatives; danger identifies a destructive action with explicit copy. Default, hover, focus-visible, disabled and busy are represented.

Enter/Space activates through native button behavior. Busy must preserve the label and button width. The application prevents duplicate submissions and clears busy on success or failure.

## Accessibility

Use a native button. Label icon-only actions separately. Disabled controls are skipped in keyboard order; put any explanation nearby. Busy is not proof of success.

## Responsive and content rules

Allow wrapping for translated labels. Use full width only in a named composition; avoid fixed text widths. Keep the control at least the shared height.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-button-radius` | `--ss-radius-control` |
| `--ss-button-background` | `--ss-color-action` |
| `--ss-button-padding-x` | `--ss-control-padding-x` |
| `font / height` | `--ss-font-body / --ss-control-height` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=8-652)
