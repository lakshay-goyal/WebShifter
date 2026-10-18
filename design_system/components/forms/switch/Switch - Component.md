---
id: switch
title: Switch
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Switch

Control an immediately applied on/off preference.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/switch-reference.html) · [CSS](reference/switch.css) · [Metadata](switch.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a binary setting that takes effect as soon as it is toggled — restock alerts, order updates, display preferences.

**Avoid:** consent acknowledgements, choices applied only after submit (use a checkbox), and settings that need a "Save" step.

| Need | Variant |
| --- | --- |
| One setting inside a card or settings list | `plain` (default) |
| A labelled settings row with the track at the inline end | `row` |
| A standalone panel that needs a short explanation | `tile` |
| A setting the shopper cannot change | `disabled` with a reason |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-switch` | The `<label>` wrapper; clicking the text or track toggles the switch. |
| `<input type="checkbox" role="switch">` | Native input, visually hidden but focusable; it owns checked, disabled and the keyboard behavior. |
| `.ss-switch-track` | Presentational track with `aria-hidden="true"`; the thumb is its `::after`. |
| `.ss-switch-text`, `.ss-switch-title`, `.ss-switch-note` | Label line, strong title and muted explanation. |
| `data-variant` / `ss-switch--*` | `plain` (default), `row`, `tile`. |
| `checked` / `disabled` | Persisted state; a disabled switch explains who can change it. |

## Variants, states and behavior

Plain puts the track before the label. Row and tile place the text first and the track at the inline
end with `order`, keep the label stable, and add a border; tile also aligns the track to the top of a
two-line explanation. On is the action fill, off is the border colour, and hover darkens only the off
track.

The reference shows plain, row and tile, on and off, disabled and a focus note. Focus is drawn on the
track from `input:focus-visible + .ss-switch-track`, so it is visible even though the input is
clipped. Space toggles natively; no key handler is needed or provided.

## Accessibility

Keep the checked property as the single source of truth and do not add a conflicting `aria-checked`.
The accessible name comes from the wrapping label; the label names the setting and never changes to
"On"/"Off". The hidden input is clipped, not `display:none`, so it keeps focus and the native switch
semantics. Never rely on thumb position alone: colour, text and the programmatic state all agree.

## Responsive and content rules

The track has a fixed inline size and the text takes the remaining space; both wrap at 320px. Keep the
explanation outside the track and to one or two short lines. Do not use a switch for a setting that
needs confirmation — that is a checkbox plus an explicit action.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-switch-track-inline` | `2.75rem` | Track width; the thumb travel follows it. |
| `--ss-switch-track-block` | `1.5rem` | Track height. |
| `--ss-switch-thumb-size` | `1.125rem` | Thumb diameter. |
| `--ss-switch-gap` | `--ss-space-3` | Space between track and label. |
| `--ss-switch-radius` | `--ss-radius-control` | Row and tile radius. |

## Dependencies and adoption

`checkbox` provides the shared form foundations and tokens; the switch keeps its own track and thumb.
The platform adapter owns persistence, optimistic updates, rollback on failure and any confirmation
copy. If saving fails, restore the previous position and announce the error — never leave the track
showing an unsaved state.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1040)
