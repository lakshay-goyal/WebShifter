---
id: range
title: Range slider
type: component
status: reference
version: 0.5.0
tags: [design-system, forms]
---
# Range slider

Choose an approximate bounded numeric value.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/range-reference.html) · [CSS](reference/range.css) · [Metadata](range.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** approximate values where the exact number matters less than the direction — gallery zoom, filter thresholds, display density, a price window shown as two visible inputs.

**Avoid:** exact amounts such as a quantity (use a text input or a stepper), long option lists, and any value a shopper must be able to state precisely without a keyboard. Never use a range as the only control for a purchase-critical number.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Setting adjusted in place next to its result | `standard` (default) | Product image zoom |
| Filter inside a sidebar or drawer on a tinted surface | `panel` | Minimum discount — 30% |
| Dense toolbar or thumbnail strip | `minimal` | Gallery zoom |
| Price window as two visible inputs plus a rail | `dual` | Price — USD 20.00 – USD 80.00 |
| Value that must stay inside a window | any variant + `min` / `max` / `step` | 0–70 in 5% steps |
| Waiting for a debounced filter request | `data-state="updating"` / `aria-busy` | readout mutes, cursor shows progress |
| Setting temporarily unavailable | `disabled`, keeping the current value visible | filter cannot be applied |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `class` | `ss-range` on the native `input type="range"`; a single control never changes appearance by itself. |
| `data-variant` / `ss-range--minimal` | On the input: `standard` (default) or `minimal`. |
| `data-variant="dual"` / `.ss-range--dual` | On the `.ss-range-field` wrapper: replaces the single input with two visible number inputs plus `.ss-range-dual-track`. |
| `min` / `max` / `step` | Always set all three; the browser blocks values outside the range. |
| `id` + `<label for>` | Required visible label in `.ss-range-row`. |
| output slot | `<output class="ss-range-output" for="…" id="…">` shows the current value; add `.ss-range-output--chip` for the pill presentation. |
| wrapper slots | `.ss-range-field` for the stacked layout, `.ss-range-panel` for the tinted filter panel, `.ss-range-dual-inputs` for the pair. |
| `data-state="updating"` / `aria-busy="true"` | On the field while the adapter waits for a debounced request; the readout mutes and the control shows a progress cursor. |

## Variants, states and behavior

`standard` is the base appearance. `panel` sits on the subtle surface used by filter sidebars and flips
the track and thumb ring to the surface colour so the thumb reads as cut out of the panel. `minimal`
reduces the track and thumb for dense toolbars. `dual` replaces the single control with two visible
number inputs and a presentational rail: the rail fill reads `--ss-range-dual-start` and
`--ss-range-dual-end`, which the adapter updates from the current pair.

Native range inputs have no second thumb, so `dual` deliberately shows the two values as real,
labelled, keyboard-typed inputs instead of faking a two-thumb drag. The **adapter wires the pair**:
clamp both numbers to the domain, swap them when they cross, keep `min <= max` when either field
changes, debounce the filter request and re-validate server-side. The reference script mirrors that
clamping for the demo only; the component ships no behaviour of its own.

The native single control keeps keyboard support (arrows, Page keys, Home/End) and the browser's own
drag behavior; the component only paints the track and the thumb through `::-webkit-slider-*` and
`::-moz-range-*` pseudo-elements and keeps `accent-color` as the fallback for engines that are not
handled explicitly. The small script in this reference mirrors the value into the output element and is
demonstration-only — an application binds the value to its own state, formats it (for example as a
currency) and persists it. Range values are suggestions until the server accepts them: re-validate on
submit and treat a filter as approximate.

## Accessibility

The label must name the value being chosen, and the readout must be visible: the `<output>` element
with a matching `for` is announced with the control in most screen readers. Always set `min`, `max` and
`step` so the control can be operated predictably. Keyboard support comes from the browser — do not
remove focus styles; the reference keeps the shared 3px outline and adds an accent ring on the thumb.
Do not encode meaning in the thumb position alone: show the formatted value in text. In the `dual`
variant both number inputs are labelled ("From", "To") and stay natively focusable; the rail is
`aria-hidden` because the numbers carry the state. Format the reaching screen reader with an
`aria-live="polite"` readout during updates, and never block the control while a request is in flight.

## Responsive and content rules

The control fills its container and the label row wraps, so it holds at 320px. Keep the label short and
the readout numeric. The dual inputs stack in one row of two columns and keep ≥16px text so mobile
browsers do not zoom when they are tapped; on very narrow sheets pair the slider with a text input
through the adapter instead of shrinking the target. The single control keeps the 44px minimum touch
height from `--ss-component-range-min-block-size`.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-range-accent` | `--ss-component-range-accent-color` | Thumb fill, focus ring, native accent colour and the dual rail fill. |
| `--ss-range-thickness` | `.375rem` | Track and dual rail thickness. |
| `--ss-range-thumb-size` | `1.25rem` | Thumb size; the control keeps the 44px minimum touch height. |
| `--ss-range-track` | `--ss-color-surface-subtle` | Track and rail fill. |
| `--ss-range-thumb-ring` | `--ss-color-surface` | Ring that separates the thumb from the track. |
| `--ss-range-radius` | `--ss-radius-control` | Panel corner radius. |
| `--ss-range-gap` | `--ss-space-2` | Space between label row, control and output (dual: `--ss-space-3`). |
| `--ss-range-output-color` | `--ss-color-text` | Value output colour. |
| `--ss-range-chip-background` / `--ss-range-chip-border` | `--ss-color-surface-subtle` / `--ss-color-border` | Value chip paint. |
| `--ss-range-dual-start` / `--ss-range-dual-end` | `0%` / `100%` | Rail fill window; the adapter updates it from the current pair. |

The `panel` and `minimal` appearances declare their own defaults for track, ring, thickness and thumb
size; override them with a more specific selector when a project needs different weights.

## Dependencies and adoption

Shared tokens and base styles only; the demonstration script `range.js` mirrors the value into the
output element, wires any input that carries `data-range-output` and demonstrates the dual clamping
for `data-range-dual`. The platform adapter owns the bound value, formatting, persistence, debouncing
of filter requests and server-side validation.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1088)
