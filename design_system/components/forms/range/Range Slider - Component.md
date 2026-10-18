---
id: range
title: Range slider
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Range slider

Choose an approximate bounded numeric value.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/range-reference.html) · [CSS](reference/range.css) · [Metadata](range.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** approximate values where the exact number matters less than the direction — gallery zoom, filter thresholds, display density.

**Avoid:** exact amounts such as a price or a quantity (use a text input or a stepper), long option lists, and any value a shopper must be able to state precisely without a keyboard. Never use a range as the only control for a purchase-critical number.

| Need | Variant |
| --- | --- |
| Setting adjusted in place next to its result | `standard` |
| Filter inside a sidebar or drawer on a tinted surface | `panel` |
| Dense toolbar or thumbnail strip | `minimal` |
| Value that must stay inside a window | any variant + `min` / `max` / `step` |
| Setting temporarily unavailable | `disabled`, keeping the current value visible |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `class` | `ss-range` on the native `input type="range"`. |
| `data-variant` / `ss-range--panel\|minimal` | Optional appearance; the base class is the `standard` appearance. |
| `min` / `max` / `step` | Always set all three; the browser blocks values outside the range. |
| `id` + `<label for>` | Required visible label in `.ss-range-row`. |
| output slot | `<output class="ss-range-output" for="…" id="…">` shows the current value. |
| wrapper slots | `.ss-range-field` for the stacked layout, `.ss-range-panel` for the tinted filter panel. |

## Variants, states and behavior

`standard` is the base appearance. `panel` sits on the subtle surface used by filter sidebars and flips
the track and thumb ring to the surface colour so the thumb reads as cut out of the panel. `minimal`
reduces the track and thumb for dense toolbars. The reference shows all three appearances plus bounded,
focus, keyboard and disabled states.

The native control keeps keyboard support (arrows, Page keys, Home/End) and the browser's own drag
behavior; the component only paints the track and the thumb through `::-webkit-slider-*` and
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
Do not encode meaning in the thumb position alone: show the formatted value in text.

## Responsive and content rules

The control fills its container and the label row wraps, so it holds at 320px. Keep the label short and
the readout numeric. When the platform cannot render a range reliably (for example a very narrow mobile
sheet), pair it with a text input through the adapter instead of shrinking the target.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-range-accent` | `--ss-component-range-accent-color` | Thumb fill, focus ring and native accent colour. |
| `--ss-range-thickness` | `.375rem` | Track thickness. |
| `--ss-range-thumb-size` | `1.25rem` | Thumb size; the control keeps the 44px minimum touch height. |
| `--ss-range-track` | `--ss-color-surface-subtle` | Track fill. |
| `--ss-range-thumb-ring` | `--ss-color-surface` | Ring that separates the thumb from the track. |
| `--ss-range-radius` | `--ss-radius-control` | Panel corner radius. |
| `--ss-range-gap` | `--ss-space-2` | Space between label row, control and output. |
| `--ss-range-output-color` | `--ss-color-text` | Value output colour. |

The `panel` and `minimal` appearances declare their own defaults for track, ring, thickness and thumb
size; override them with a more specific selector when a project needs different weights.

## Dependencies and adoption

Shared tokens and base styles only; the demonstration script `range.js` mirrors the value into the
output element and wires any input that carries `data-range-output`. The platform adapter owns the
bound value, formatting, persistence, debouncing of filter requests and server-side validation.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1088)
