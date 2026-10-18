---
id: icon-button
title: Icon button
type: component
status: reference
version: 0.2.0
tags: [design-system, actions]
---
# Icon button

Expose a compact action with an explicit accessible name.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/icon-button-reference.html) · [CSS](reference/icon-button.css) · [Metadata](icon-button.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Close, remove, previous or next controls when space is constrained.

**Avoid:** Unfamiliar commands that need a visible text label.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| label | Required aria-label or visually hidden text. |
| icon | Decorative SVG; aria-hidden=true. |

## Variants, states and behavior

Default, hover, focus, disabled. Toggle actions additionally expose aria-pressed; do not imply that state for ordinary commands.

Use native activation. A tooltip may add explanation but must not supply the only name.

## Accessibility

Keep the label specific, for example “Remove canvas tote”. Never make a bare SVG focusable.

## Responsive and content rules

Keep square dimensions; expand hit area without overlapping other targets.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-icon-button-size` | `--ss-control-height` |
| `radius` | `--ss-radius-control` |

## Dependencies and adoption

`button`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-56)
