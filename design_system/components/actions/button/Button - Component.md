---
id: button
title: Button
type: component
status: reference
version: 0.3.0
tags: [design-system, actions]
---
# Button

Trigger one clearly named action.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/button-reference.html) · [CSS](reference/button.css) · [Metadata](button.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** submitting forms, adding to cart, applying filters, opening dialogs, confirming a step.

**Avoid:** navigation with a real destination; style an anchor with the same class instead of scripting a button.

| Need | Variant |
| --- | --- |
| Complete the main purchase or save action | `primary` |
| Support the main action without competing | `secondary` |
| Alternative decision (compare, choose another option) | `outline` |
| Quiet product tool (size guide, share, wishlist) | `ghost` |
| Inline tertiary link action inside text | `link` |
| Accelerated one-step checkout beside *Add to cart* | `express` |
| Destructive action with explicit copy | `danger` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-button--*` | One of the seven appearances above; default is `primary`. |
| `data-size` / `ss-button--sm|lg` | `sm` 40px (44px on touch), default 44px, `lg` 52px. The 0.2.x value `small` is accepted as an alias of `sm`. |
| `data-block` | Full-width modifier for named compositions such as a cart drawer. |
| label | Required action verb; text may wrap. |
| icon slots | Decorative inline SVG with `aria-hidden="true"` before or after the label. |
| `disabled` / `aria-disabled="true"` | Native disabled for buttons; `aria-disabled` for action-style anchors. |
| `aria-busy="true"` | While the application waits for an authoritative response. |

## Variants, states and behavior

Every variant shares hover, focus-visible, active, disabled and busy states; the reference shows all
seven appearances plus sizes, full width and icon examples. Hover changes paint only — never size or
position — and the active state nudges the button by 1px for tactile feedback.

Variant hooks follow one pattern: the variant rule sets `--ss-button-background`, `--ss-button-color`
and their hover companions, and the base rule reads them with theme-token fallbacks. A project can
override any variant by re-declaring the hook (for example on a scoped wrapper) without editing the
component CSS.

Enter/Space activates through native button behavior. Busy preserves the label and width; the
application prevents duplicate submissions and clears busy on success or failure. Express checkout
buttons skip the cart on the platform that supports them — say so in the label or adjacent copy.

## Accessibility

Use a native `<button>` with `type="button"` unless the control submits a real form. Icon-only
actions belong to the icon button component. Disabled controls leave the keyboard tab order; put an
explanation nearby. Busy is not proof of success: announce the authoritative result separately.
Focus-visible uses the shared 3px outline from the foundation.

## Responsive and content rules

Allow label wrapping for translations and long prices; `overflow-wrap:anywhere` prevents 320px
overflow. Use `data-block` only inside a named composition. Keep one filled primary action per task
region; a sticky mobile bar repeats the same primary, never a second competing action.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-button-radius` | `--ss-radius-control` | Corner radius of every variant. |
| `--ss-button-background` | `--ss-color-action` | Fill; each variant declares its own. |
| `--ss-button-color` | `--ss-component-button-color` | Label color. |
| `--ss-button-border-color` | `transparent` | Border, used by the outline variant. |
| `--ss-button-padding-x` | `--ss-control-padding-x` | Inline padding. |
| `--ss-button-min-block-size` | `--ss-component-button-min-block-size` | Control height. |
| `--ss-button-gap` | `--ss-component-button-gap` | Space between icon and label. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. `.ss-button-group` is provided for row layouts of
related actions. The platform adapter owns submit handling, pending/duplicate submission, server
errors and the authoritative cart state.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=8-652)
