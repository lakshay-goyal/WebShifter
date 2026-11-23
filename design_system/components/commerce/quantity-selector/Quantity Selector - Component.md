---
id: quantity-selector
title: Quantity selector
type: component
status: reference
version: 0.5.0
tags: [design-system, commerce]
---
# Quantity selector

Choose a valid purchase quantity without losing exact numeric entry.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/quantity-selector-reference.html) · [CSS](reference/quantity-selector.css) · [Metadata](quantity-selector.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product purchase panels, cart lines, bundle builders and quick-order forms.

**Avoid:** browser-only inventory authority, clamping a typed value before the user has corrected it, and a stepper for a ladder of ten or more options.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Purchase panel with a clear border | `outline` (default) | Qty 1 |
| Compact summary on a subtle fill | `soft` | Qty 2 |
| Touch-first, separately spaced targets | `separated` | 1 pack |
| Dense cart rows and order review | `inline` (with `data-size="sm"`) | Qty 2 |
| Fully rounded, touch-first brand frame | `pill` | Qty 1 |
| Large ranges (10+ options) or tight space | `select` (native `<select>`) | Pack quantity 1–12 |
| Nothing can be bought yet | `input disabled` — both steps disable too | Unavailable until a size is selected |

Sizes are `sm`, `md` (default 44px targets) and `lg`; `small`, `medium` and `large` remain accepted aliases. Every variant composes with every size; variant and size rules only set geometry/paint, so stepping behaviour is identical everywhere.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `[data-quantity]` root | Required behaviour hook. The script binds one root, one `input` and the `[data-step]` buttons. |
| `<input type="number">` | `min`, `max`, `step` and `value` come from server-confirmed limits; the demo uses 1/10/1. |
| `<select>` (variant `select`) | Native control for 10+ options. The script ignores a root without an `input`, so the select also works with no JavaScript at all. |
| `.ss-quantity-button[data-step="-1"\|"1"]` | Real buttons with an `aria-label`; disabled at the lower and upper bound. |
| `data-variant` / `ss-quantity--*` | `outline`, `soft`, `separated`, `inline`, `pill` or `select`; default `outline`. |
| `data-size` / `ss-quantity--sm\|lg` | `sm` squares the steps at 2.5rem, `lg` at 3.25rem; touch pointers raise `sm` to 2.75rem. |
| `aria-invalid="true"` / `data-state="invalid"` | Danger border on the group and danger text colour on the value; pair with `.ss-field-error`. |
| `data-state="at-min"` / `"at-max"` | Optional adapter hint that dims the bound step; the script already disables it. |
| `aria-busy="true"` | Progress cursor while the platform confirms the cart line. |
| `.ss-field-help` / `.ss-field-error` | Help and error messages through the `field` dependency; wire the error with `aria-describedby`. |

## Variants, states and behavior

The reference keeps the documented hooks: the root carries `[data-quantity]`, the demo input is `#qty` with `min="1" max="10" value="1"`, and the two step buttons are `[data-step="-1"]` and `[data-step="1"]` — exactly one live instance per page, which is why the gallery tiles are labelled static previews. Minus is disabled at the minimum, plus is disabled at the maximum, and a typed value that fails `checkValidity()` (for example `0`, or empty with `required`) is reported and blocks stepping instead of being silently changed.

Busy keeps the current value on screen; disabled propagates to both steps, so a disabled input can never step. The script is a deferred classic script: it guards double initialisation, tolerates a missing input, and re-syncs on every `input` event, including typed entry and paste. `data-state="invalid"` gives an adapter the same danger border without touching the input, while `aria-invalid="true"` keeps the native relationship to the error message.

The `select` variant is progressive enhancement in the honest direction: for a ladder of ten or more quantities (bulk packs, wholesale cases) a native `<select>` beats a stepper, keeps native keyboard behaviour, and the script stays out of the way because the root has no numeric `input`. Choose the stepper under ten options and the select at ten or more; never render both for the same field.

## Accessibility

The `<label for>` names the input; the steps carry “Decrease quantity” and “Increase quantity” labels. Focus stays on the input while stepping, so a keyboard user can type an exact amount and correct it. The shared 3px focus ring is kept and moved inside the group with `outline-offset:-3px` so the rounded frame cannot clip it. Error text is a real message, not a colour change.

## Responsive and content rules

The group is `inline-flex` and shrinks with its container; step targets stay at least 2.5rem and reach 2.75rem on coarse pointers. Give every instance a unique `id` and `name` when a page shows more than one product. Never present an unavailable quantity as “0”: disable the control and explain why nearby, and lock the increase step when stock is below the requested amount.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-quantity-selector-width` | `3.5rem` (`3rem` sm, `4rem` lg) | Width of the numeric input. |
| `--ss-quantity-selector-radius` | `--ss-radius-control` | Corner radius of the group, separated cells and select. |
| `--ss-quantity-selector-background` | `--ss-color-surface` | Group fill; `soft` uses `--ss-color-surface-subtle`. |
| `--ss-quantity-selector-border-color` | `--ss-color-border` | Frame, input divider and select border. |
| `--ss-quantity-selector-border-width` | `--ss-border-thin` | Frame and divider width; `invalid` uses `--ss-border-strong`. |
| `--ss-quantity-selector-color` | `--ss-color-text` | Value and select text colour. |
| `--ss-quantity-selector-button-size` | `--ss-control-height` | Step button square (and select minimum height). |
| `--ss-quantity-selector-button-color` | `--ss-color-text` | Step glyph colour. |
| `--ss-quantity-selector-button-hover-background` | `--ss-color-surface-subtle` | Hover fill of a step. |
| `--ss-quantity-selector-glyph-size` | `1.25em` | Size of the − and + glyphs. |
| `--ss-quantity-selector-gap` | `--ss-space-2` | Gap between cells in the `separated` variant. |
| `--ss-quantity-width`, `--ss-quantity-radius`, `--ss-quantity-background`, `--ss-quantity-button-size` | early names | Legacy hooks kept as fallbacks; prefer the `--ss-quantity-selector-*` names. |

## Dependencies and adoption

`field`, `button`. `field` provides the label, help and error text; `button` is the shared action component, so step buttons deliberately use `.ss-quantity-button` instead of `.ss-button` to keep the group compact. Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. [quantity-selector.js](reference/quantity-selector.js) implements the local stepping; initialize it after markup and dispose listeners when your runtime unmounts it. The adapter owns stock limits, cart mutation and server errors.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1964)
