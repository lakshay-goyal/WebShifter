---
id: stepper
title: Step indicator
type: component
status: reference
version: 0.3.0
tags: [design-system, navigation]
---
# Step indicator

Show location and completion within a multistep task.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/stepper-reference.html) · [CSS](reference/stepper.css) · [Metadata](stepper.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** checkout, made-to-order production progress, onboarding and application wizards.

**Avoid:** pretending a locked future step is available; this is a status display, not a scripted wizard.

| Need | Variant |
| --- | --- |
| Checkout and order progress at the top of a page | `line` (default) |
| Multi-column summaries and onboarding | `cards` |
| Narrow checkout column or a wizard with long notes | `vertical` |
| Completed step | `data-state="complete"` |
| Step in progress | `data-state="current"` plus `aria-current="step"` |
| Step that needs attention | `data-state="error"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-steps--*` | `line`, `cards` or `vertical` on the `ol`. |
| `data-state` | `complete`, `current`, `upcoming` or `error` on each `li.ss-step`. |
| `aria-current="step"` | Exactly one step, the one the visitor is on. |
| `ss-step-marker` | Circular marker: number until complete, then a check. Decorative, so it is `aria-hidden="true"`. |
| `ss-step-label` / `ss-step-note` | Visible name plus a status word — “Completed”, “Current step”, “Upcoming”, “Needs attention”. |
| label link | A completed step may link back when returning keeps the entered values. |

## Variants, states and behavior

The three layouts share the same item structure, so switching is one attribute on the list. Every
state is carried by three signals at once: the rule or rail color, the marker fill and the visible
status word in the note. The reference shows all three layouts, the four states, a “back” link on a
completed step, and long made-to-order labels.

Nothing is scripted: the stepper describes state, and the platform decides when state changes.
Unavailable steps have no hover or focus state because they are text, not controls. Completed steps
link only when going back is safe. Errors are named on the affected step and echoed by the form
field that caused them.

## Accessibility

Use an ordered list — the sequence is meaningful. Exactly one step carries `aria-current="step"`.
Keep the visible status words; color and the marker shape are not sufficient on their own, and a
check glyph alone does not tell a screen reader that a step is done. The marker is decorative
(`aria-hidden="true"`). When a completed step links back, give it a label that says where it goes
(“Bag, adjust quantities”), not just a number.

## Responsive and content rules

The line layout wraps, so a 320px viewport shows stacked steps rather than a clipped row; cards
reflow to one column and the vertical layout is narrow by design. Labels and notes wrap, and step
copy names the real task — for made-to-order items keep production and shipping as separate steps
instead of one “Processing” label. Provide enough inline space for translations.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-stepper-gap` | `--ss-component-stepper-gap` | Space between steps in every layout. |
| `--ss-stepper-marker-size` | `2rem` | Width and height of the step marker. |
| `--ss-step-accent` | per-state token | Top rule, card rule and vertical rail color. |
| `--ss-step-marker-background` | per-state token | Marker fill. |
| `--ss-step-marker-color` | per-state token | Marker number and check color. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The adapter owns transition validation, state
persistence, back-navigation rules and the authoritative order of steps. Keep one step machine in
one place — do not duplicate progress state in the stepper markup and the form.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1328)
