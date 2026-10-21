---
id: progress
title: Progress indicator
type: component
status: reference
version: 0.5.0
tags: [design-system, feedback]
---
# Progress indicator

Show measurable task progress or an explicitly unknown duration.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/progress-reference.html) · [CSS](reference/progress.css) · [Metadata](progress.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** work with a countable step — free-delivery threshold, checkout steps, loyalty tier, product import, stock sync.

**Avoid:** invented percentages, countdown pressure and decorative bars that never change; a spinner or a status line fits unknown, unmeasurable work better.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| In-page progress: setup, forms, uploads | `standard` (default) | Account setup · 3 of 4 steps |
| Dense rows, tables, account summaries, cart drawer | `slim` | Delivery estimate · step 2 of 3 |
| Hero or drawer summary where the value is the message | `strong` | Gold tier · USD 180 of USD 300 |
| Healthy, running work | tone `success` or `data-state="complete"` | Free delivery unlocked |
| Work that stopped and needs attention | tone `danger` | Upload paused · 18 of 40 files |
| Campaign meter the store can verify | tone `sale` | Referral rewards · 7 of 10 |
| Neutral work in progress | tone `action` (default) | Checkout steps · 2 of 4 |
| Duration that is genuinely unknown | no `value` on `<progress>` | Preparing images |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-progress--standard\|slim\|strong` | Thickness only; default is `standard` at 12px, `slim` is 4px, `strong` is 20px. Each reads its own `--ss-progress-*-height` hook. |
| `data-tone` / `ss-progress--action\|success\|danger\|sale` | Fill colour; without a tone the fill follows `--ss-component-progress-accent-color`. |
| `data-state="complete"` | Sets the success accent on the bar and, on the label row, turns `.ss-progress-value` success as well. |
| `value` / `max` | Native attributes on `<progress>`. Use real counts; state the unit in the label. |
| label | `<label for="…">` around or beside the bar, always with the count in words. |
| `.ss-progress-label` | Row with the task name and `.ss-progress-value`; the value uses tabular numerals so digits do not jump. |
| `.ss-progress-message` | One sentence under the bar — "Add $12.00 more for free delivery". Optional. |

## Variants, states and behavior

One bar, three thicknesses, styled through `appearance: none` so the track, fill and radius come from
tokens in every engine. Determinate uses a native `value`; `data-state="complete"` marks a finished bar as
success; omitting `value` leaves the bar indeterminate, where the reference draws a sweep only when
`prefers-reduced-motion: no-preference` allows it and keeps a static sliver otherwise (the sliver stays in
`--ss-color-text-muted`, because a tone cannot describe an unmeasurable duration).

`.ss-progress-value` carries the numeric output: tabular numerals, strong weight and the
`--ss-progress-value-color` hook, which defaults to the surrounding text colour so the count stays at full
contrast. Add `data-state="complete"` to the label row (or to the value itself) and the number turns
success. `.ss-progress-message` renders the sentence that follows most storefront meters — "Add $12.00 more
for free delivery" — and accepts the same complete state. The fill transitions on `inline-size` for one
`--ss-duration-normal`, which keeps short updates readable without animating attention-grabbing motion.

**Free-delivery composition (sample).** The recurring storefront case is a threshold meter: a
`.ss-progress-label` row with the amount so far and the target, the `<progress>` bar, and a
`.ss-progress-message` sentence with the remaining amount (`Add $12.00 more for free delivery`). When the
threshold is met, both the bar and the label row take `data-state="complete"` and the message becomes
`Free delivery unlocked.` The reference shows both stages, plus a slim cart-drawer summary. The reference
also demonstrates determinacy, both previous tones, the new sale tone, a long label at narrow widths and the
unknown-duration case.

Application code owns the numbers. Update from authoritative responses, throttle updates to the display
rate, and never animate a value the store cannot verify — no "3 people are shopping this size" style
theater. Free-delivery amounts must match the shipping rule the checkout actually applies.

## Accessibility

Use native `<progress>` with a label; the label element is associated with `for`/`id`, so the website keeps
the accessible name and the progressbar role. Keep the numeric count visible as text outside the element as
well — `.ss-progress-value` exists for that — and do not let the bar be the only place a number appears.
Assistive technology announces value changes: keep the update frequency low, or describe the task with
`aria-valuetext` when a raw percentage would be meaningless. A colour tone never carries the state alone;
the message sentence and the label wording do. Under `prefers-reduced-motion: reduce` the indeterminate
sweep is not rendered at all, so the label carries the meaning.

## Responsive and content rules

The bar fills the width of its container; place it inside a `min-w-0` wrapper when it sits in a flex row
with text. Labels wrap and keep the value right-aligned on wide screens, stacking below the label at 320px.
Use one progress bar per task. Threshold copy must be honest: "Free delivery progress USD 32 of USD 50" is
a fact, "hurry, almost gone" is not. Keep `.ss-progress-message` to one sentence and never let it promise a
discount or a date the platform cannot confirm.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-progress-height` | `0.75rem` | Bar thickness; each variant declares its own via `--ss-progress-standard-height`, `--ss-progress-slim-height` and `--ss-progress-strong-height`. |
| `--ss-progress-accent` | `--ss-color-action` | Fill colour, overrides every tone. |
| `--ss-progress-track` | `--ss-color-surface-subtle` | Track behind the fill. |
| `--ss-progress-radius` | `--ss-radius-pill` | Corner radius of track and fill. |
| `--ss-progress-label-gap` / `--ss-progress-label-margin` | `--ss-space-2` / `--ss-space-2` | Space between the label and the count, and below the row. |
| `--ss-progress-value-color` | `inherit` | Numeric output colour; `--ss-progress-value-complete-color` (success) applies in the complete state. |
| `--ss-progress-message-color` / `--ss-progress-message-margin` | `--ss-color-text-muted` / `--ss-space-2` | Sentence under the bar; `--ss-progress-message-complete-color` applies in the complete state. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependency IDs. The platform adapter owns the
real counts, the shipping threshold, the polling or streaming strategy, throttling and the wording that
accompanies a completed or failed task.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1432)
