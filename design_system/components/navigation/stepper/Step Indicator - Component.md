---
id: stepper
title: Step indicator
type: component
status: reference
version: 0.4.0
tags: [design-system, navigation]
---
# Step indicator

Show location and completion within a multistep task.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/stepper-reference.html) · [CSS](reference/stepper.css) · [Metadata](stepper.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** checkout, made-to-order production progress, onboarding and application wizards.

**Avoid:** pretending a locked future step is available; this is a status display, not a scripted wizard.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Checkout and order progress at the top of a page | `line` (default) | Cart, Delivery, Payment, Review |
| Multi-column summaries and onboarding | `cards` | Cart, Delivery, Payment |
| Narrow checkout column or a wizard with long notes | `vertical` | Artwork approved, Production |
| Slim bar inside a sticky checkout header | `progress` | Step 2 of 3 · Delivery |
| Dense sticky bar or order-detail header | `data-size="compact"` | Cart, Delivery, Payment |
| Completed step | `data-state="complete"` | Completed · 2 items |
| Step in progress | `data-state="current"` plus `aria-current="step"` | Current step · Standard delivery |
| Step that needs attention | `data-state="error"` | Needs attention · Card declined |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-steps--*` | `line` (default), `cards`, `vertical` or `progress` on the `ol`. |
| `data-size` / `ss-steps--*` | `compact` drops the marker to 24px and the gap to 8px; `ss-steps--compact` is the class alias. |
| `data-state` | `complete`, `current`, `upcoming` or `error` on each `li.ss-step`. |
| `aria-current="step"` | Exactly one step, the one the visitor is on. |
| `ss-step-marker` | Circular marker: number until complete, then a check. Decorative, so it is `aria-hidden="true"`. In `progress` it becomes the full-width segment. |
| `ss-step-label` / `ss-step-note` | Visible name plus a status word — “Completed”, “Current step”, “Upcoming”, “Needs attention”. |
| `ss-steps-progress-label` | Visible caption above the `progress` bar: “Step 2 of 3 · Delivery”. The only place the progress layout carries its words. |
| label link | A completed step may link back when returning keeps the entered values. |

## Variants, states and behavior

The four layouts share the same item structure, so switching is one attribute on the list. Every
state is carried by three signals at once: the rule or rail color, the marker fill and the visible
status word in the note. The reference shows all four layouts, the four states, a “back” link on a
completed step, the compact size, and long made-to-order labels.

`progress` is the slim checkout bar: one six-pixel segment per step colored by state, the position
stated in words by `ss-steps-progress-label`, and the step names kept visible below each segment. It
hides the per-step notes on purpose — in a 24px-tall sticky strip the caption is the place for words
— so a project that uses it keeps the caption live and accurate. The segment height and the gap are
hooks (`--ss-stepper-progress-height`, `--ss-stepper-gap`), and the segment colors still come from
each step’s `data-state`, so a themed project never re-declares them.

`compact` drops the marker to 24px and the gap to 8px for a sticky mobile bar or a dense order-detail
header. The marker is decoration, so a smaller marker is safe; any real control inside the step keeps
its own 44px target, and the status words stay in the note.

Nothing is scripted: the stepper describes state, and the platform decides when state changes.
Unavailable steps have no hover or focus state because they are text, not controls. Completed steps
link only when going back is safe. Errors are named on the affected step and echoed by the form
field that caused them.

## Accessibility

Use an ordered list — the sequence is meaningful. Exactly one step carries `aria-current="step"`.
Keep the visible status words; color and the marker shape are not sufficient on their own, and a
check glyph alone does not tell a screen reader that a step is done. The marker is decorative
(`aria-hidden="true"`), including in the `progress` layout where the segment carries no text. When a
completed step links back, give it a label that says where it goes (“Cart, adjust quantities”), not
just a number. Announce a step change politely when the stepper updates without a page reload.

## Responsive and content rules

The line layout wraps, so a 320px viewport shows stacked steps rather than a clipped row; cards
reflow to one column, the vertical layout is narrow by design and the progress segments drop to two
rows in a very narrow column. Labels and notes wrap, and step copy names the real task — for
made-to-order items keep production and shipping as separate steps instead of one “Processing”
label. Use four steps at most for checkout (Cart, Delivery, Payment, Review) and provide enough
inline space for translations.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-stepper-gap` | `--ss-component-stepper-gap` | Space between steps in every layout; `compact` sets `--ss-space-2`. |
| `--ss-stepper-marker-size` | `2rem` | Width and height of the step marker; `compact` sets `1.5rem`. |
| `--ss-stepper-progress-height` | `.375rem` | Segment height in the `progress` layout. |
| `--ss-step-accent` | per-state token | Top rule, card rule, vertical rail and progress segment color. |
| `--ss-step-marker-background` | per-state token | Marker fill in line, cards and vertical. |
| `--ss-step-marker-color` | per-state token | Marker number and check color. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The adapter owns transition validation, state
persistence, back-navigation rules and the authoritative order of steps. Keep one step machine in
one place — do not duplicate progress state in the stepper markup and the form.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1328)
