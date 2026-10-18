---
id: progress
title: Progress indicator
type: component
status: reference
version: 0.3.0
tags: [design-system, feedback]
---
# Progress indicator

Show measurable task progress or an explicitly unknown duration.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/progress-reference.html) · [CSS](reference/progress.css) · [Metadata](progress.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** work with a countable step — free-delivery threshold, checkout steps, loyalty tier, product import, stock sync.

**Avoid:** invented percentages, countdown pressure and decorative bars that never change; a spinner or a status line fits unknown, unmeasurable work better.

| Need | Variant |
| --- | --- |
| In-page progress: setup, forms, uploads | `standard` (default) |
| Dense rows, tables, account summaries | `slim` |
| Hero or drawer summary where the value is the message | `strong` |
| Healthy, running work | tone `success` or `data-state="complete"` |
| Work that stopped and needs attention | tone `danger` |
| Duration that is genuinely unknown | no `value` on `<progress>` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-progress--slim\|strong` | Thickness only; default is `standard` at 12px, `slim` is 4px, `strong` is 20px. |
| `data-tone` / `ss-progress--success\|danger` | Fill colour; without a tone the fill follows `--ss-component-progress-accent-color`. |
| `data-state="complete"` | Sets the success accent for a finished bar. |
| `value` / `max` | Native attributes on `<progress>`. Use real counts; state the unit in the label. |
| label | `<label for="…">` around or beside the bar, always with the count in words. |
| `.ss-progress-label` | Row with the task name and `.ss-progress-value`; the value uses tabular numerals. |

## Variants, states and behavior

One bar, three thicknesses, styled through `appearance: none` so the track, fill and radius come from
tokens in every engine. Determinate uses a native `value`; `data-state="complete"` marks a finished bar as
success; omitting `value` leaves the bar indeterminate, where the reference draws a sweep only when
`prefers-reduced-motion: no-preference` allows it and keeps a static sliver otherwise (the sliver stays in
`--ss-color-text-muted`, because a tone cannot describe an unmeasurable duration).

The fill transitions on `inline-size` for one `--ss-duration-normal`, which keeps short updates readable
without animating attention-grabbing motion. The reference demonstrates determinate, complete, both tones,
a long label at narrow widths and the unknown-duration case.

Application code owns the numbers. Update from authoritative responses, throttle updates to the display
rate, and never animate a value the store cannot verify — no "3 people are shopping this size" style
theater.

## Accessibility

Use native `<progress>` with a label; the label element is associated with `for`/`id`, so the website keeps
the accessible name and the progressbar role. Keep the numeric count visible as text outside the element as
well, and do not let the bar be the only place a number appears. Assistive technology announces value
changes: keep the update frequency low, or describe the task with `aria-valuetext` when a raw percentage
would be meaningless. Under `prefers-reduced-motion: reduce` the indeterminate sweep is not rendered at
all, so the label carries the meaning.

## Responsive and content rules

The bar fills the width of its container; place it inside a `min-w-0` wrapper when it sits in a flex row
with text. Labels wrap and keep the value right-aligned on wide screens, stacking below the label at 320px.
Use one progress bar per task. Threshold copy must be honest: "Free delivery progress USD 32 of USD 50" is
a fact, "hurry, almost gone" is not.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-progress-height` | `0.75rem` | Bar thickness; each variant declares its own. |
| `--ss-progress-accent` | `--ss-color-action` | Fill colour, overrides every tone. |
| `--ss-progress-track` | `--ss-color-surface-subtle` | Track behind the fill. |
| `--ss-progress-radius` | `--ss-radius-pill` | Corner radius of track and fill. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript and no dependency IDs. The platform adapter owns the
real counts, the polling or streaming strategy, throttling and the wording that accompanies a completed or
failed task.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1432)
