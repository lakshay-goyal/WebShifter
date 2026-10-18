---
id: toast
title: Toast
type: component
status: reference
version: 0.3.0
tags: [design-system, feedback]
---
# Toast

Announce a noncritical result without moving focus.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/toast-reference.html) · [CSS](reference/toast.css) · [Metadata](toast.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a background result that should not interrupt the task — added to bag, saved to wishlist, receipt sent, preferences stored.

**Avoid:** outcomes the shopper has to act on (use an `alert` or copy next to the control), field validation, payment failures, and undo decisions that outlive the toast.

| Need | Variant |
| --- | --- |
| Routine confirmation over content | `surface` (default) |
| Confirmation the shopper relies on | `success` |
| Flat confirmation inside a drawer or page region | `outline` |
| Routine outcome without colour emphasis | tone `neutral` (default) |
| In-progress result the app will replace | tone `info` |
| Completed save | tone `success` |
| Something changed that the shopper should know | tone `warning` |
| Non-blocking failure that needs a retry | tone `danger` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-toast--surface\|success\|outline` | Paint level; default is `surface`. |
| `data-tone` | `neutral`, `info`, `success`, `warning`, `danger`; drives the icon accent and border. Attribute only — a `--success` class would collide with the success variant. |
| `hidden` | Safe initial state: out of the layout and out of the announcement flow until the trigger runs. |
| icon | Decorative inline SVG with `aria-hidden="true"`; optional. |
| title / message | Short outcome plus useful detail. The live region wraps the message, not the whole toast. |
| actions | One optional action link or button inside `.ss-toast-actions`. |
| `.ss-toast-close` | Icon button; needs an explicit name such as `aria-label="Dismiss"`. |

## Variants, states and behavior

`surface` floats on the raised shadow and is the default; `success` fills the toast with the success tone;
`outline` keeps the surface, draws a 2px tone border and drops the shadow so the toast can sit inside a
drawer or a page section. Tones only tint the icon and border, which keeps the message text at full contrast
in every brand and mode.

States are hidden, visible and dismissed. The reference keeps one instance and one trigger: the trigger
unhides `[data-toast]`, clears `[data-toast-message]` and writes the result into the `role="status"` element,
so assistive technology announces the new text. The close button hides the toast and returns focus to the
trigger. The hooks `[data-toast-trigger]`, `[data-toast]`, `[data-toast-message]` and `[data-toast-close]`
stay stable; the script is a single-instance demo with a double-init guard.

## Accessibility

Put `role="status"` on the message element and keep the close button outside it, so dismissing is not
announced as a result. Never move focus into a toast, and never announce the same message repeatedly — clear
the live region first, then write the new text. The close button must be keyboard reachable and named, and
colour never carries the tone alone: the icon and the wording do.

## Responsive and content rules

The reference stays in flow under its trigger, which is honest for a demo but not a placement strategy. A
production toast needs fixed placement (usually bottom start on desktop, full width above the safe area on
mobile), queueing, a pause-on-hover timer, and safe-area, zoom and obstruction checks. `--ss-toast-width`
caps the line length; long identifiers such as `PO-2026-10-19-EXTENDED-REFERENCE` wrap instead of widening
the region.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-toast-width` | `28rem` | Maximum inline size before the message wraps. |
| `--ss-toast-radius` | `--ss-component-toast-border-radius` | Corner radius of the toast and its close button. |
| `--ss-toast-background` | `--ss-component-toast-background` | Fill; each variant declares its own. |
| `--ss-toast-ink` | `--ss-color-text` | Text colour; the success variant sets its own. |
| `--ss-toast-border-color` | `--ss-color-border` | Border colour; tones and the success variant set their own. |
| `--ss-toast-accent` | `--ss-color-text-muted` | Icon colour; each tone sets its own. |
| `--ss-toast-shadow` | `--ss-component-toast-box-shadow` | Elevation; the outline variant sets none. |
| `--ss-toast-padding` | `--ss-component-toast-padding` | Inner padding. |
| `--ss-toast-gap` | `--ss-space-3` | Space between icon, body and close button. |

## Dependencies and adoption

`button` — the trigger, the optional action and the close button use `.ss-button` or `.ss-button--link`, so
focus, disabled and busy behavior stays consistent. Copy this reference with its dependency closure using
[the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the
shared CSS once. The JavaScript in [toast.js](reference/toast.js) implements the local interaction;
initialize it after markup and dispose listeners when your runtime unmounts it. Queueing, retry policy and
the authoritative result belong to the platform adapter.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1420)
