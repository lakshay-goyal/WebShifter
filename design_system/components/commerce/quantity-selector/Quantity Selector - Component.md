---
id: quantity-selector
title: Quantity selector
type: component
status: reference
version: 0.3.0
tags: [design-system, commerce]
---
# Quantity selector

Choose a valid purchase quantity without losing exact numeric entry.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/quantity-selector-reference.html) · [CSS](reference/quantity-selector.css) · [Metadata](quantity-selector.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product purchase panels, cart lines, bundle builders and quick-order forms.

**Avoid:** browser-only inventory authority, or clamping a typed value before the user has corrected it.

| Need | Variant |
| --- | --- |
| Purchase panel with a clear border | `outline` (default) |
| Compact summary on a subtle fill | `soft` |
| Touch-first, separately spaced targets | `separated` |
| Dense cart rows and order review | `data-size="sm"` |
| Nothing can be bought yet | `input disabled` — both steps disable too |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `[data-quantity]` root | Required behaviour hook. The script binds one root, one `input` and the `[data-step]` buttons. |
| `<input type="number">` | `min`, `max`, `step` and `value` come from server-confirmed limits; the demo uses 1/10/1. |
| `.ss-quantity-button[data-step="-1"|"1"]` | Real buttons with an `aria-label`; disabled at the lower and upper bound. |
| `data-variant` / `ss-quantity--*` | `outline`, `soft` or `separated`; default `outline`. |
| `data-size` / `ss-quantity--sm` | `sm` squares the steps at 2.5rem (2.75rem on touch pointers). |
| `aria-invalid="true"` / `data-state="invalid"` | Danger border on the group and danger text colour on the value; pair with `.ss-field-error`. |
| `aria-busy="true"` | Progress cursor while the platform confirms the cart line. |
| `.ss-field-help` / `.ss-field-error` | Help and error messages through the `field` dependency; wire the error with `aria-describedby`. |

## Variants, states and behavior

The reference keeps the documented hooks: the root carries `[data-quantity]`, the demo input is `#qty` with `min="1" max="10" value="1"`, and the two step buttons are `[data-step="-1"]` and `[data-step="1"]` — exactly one live instance per page, which is why the gallery tiles are labelled static previews. Minus is disabled at the minimum, plus is disabled at the maximum, and a typed value that fails `checkValidity()` (for example `0`, or empty with `required`) is reported and blocks stepping instead of being silently changed.

Busy keeps the current value on screen; disabled propagates to both steps, so a disabled input can never step. The script is a deferred classic script: it guards double initialisation, tolerates a missing input, and re-syncs on every `input` event, including typed entry and paste. `data-state="invalid"` gives an adapter the same danger border without touching the input, while `aria-invalid="true"` keeps the native relationship to the error message.

## Accessibility

The `<label for>` names the input; the steps carry “Decrease quantity” and “Increase quantity” labels. Focus stays on the input while stepping, so a keyboard user can type an exact amount and correct it. The shared 3px focus ring is kept and moved inside the group with `outline-offset:-3px` so the rounded frame cannot clip it. Error text is a real message, not a colour change.

## Responsive and content rules

The group is `inline-flex` and shrinks with its container; step targets stay at least 2.5rem and reach 2.75rem on coarse pointers. Give every instance a unique `id` and `name` when a page shows more than one product. Never present an unavailable quantity as “0”: disable the control and explain why nearby.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-quantity-width` | `3.5rem` | Width of the numeric input; `sm` sets 3rem. |
| `--ss-quantity-radius` | `--ss-radius-control` | Corner radius of the group and of separated cells. |
| `--ss-quantity-background` | `--ss-color-surface` | Group fill; `soft` sets `--ss-color-surface-subtle`. |
| `--ss-quantity-button-size` | `--ss-control-height` | Step button square; `sm` sets 2.5rem (2.75rem on touch). |

## Dependencies and adoption

`field`, `button`. `field` provides the label, help and error text; `button` is the shared action component, so step buttons deliberately use `.ss-quantity-button` instead of `.ss-button` to keep the group compact. Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. [quantity-selector.js](reference/quantity-selector.js) implements the local stepping; initialize it after markup and dispose listeners when your runtime unmounts it. The adapter owns stock limits, cart mutation and server errors.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1964)
