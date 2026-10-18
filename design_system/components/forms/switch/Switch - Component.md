---
id: switch
title: Switch
type: component
status: reference
version: 0.4.0
tags: [design-system, forms]
---
# Switch

Control an immediately applied on/off preference.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/switch-reference.html) · [CSS](reference/switch.css) · [Metadata](switch.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** a binary setting that takes effect as soon as it is toggled — back-in-stock alerts, order updates, the billing-address shortcut, display preferences.

**Avoid:** consent acknowledgements, choices applied only after submit (use a checkbox), and settings that need a "Save" step.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| One setting inside a card or settings list | `plain` (default) | Email notifications |
| A labelled settings row with the track at the inline end | `row` | Email me when back in stock |
| A standalone panel that needs a short explanation | `tile` | Use shipping address as billing |
| A setting the shopper cannot change | `disabled` with a reason | Locked by the account administrator |

Sizes are `sm` and `md` (default); `small` and `medium` remain accepted aliases. `sm` shrinks the track, thumb and padding for dense desktop lists; on coarse pointers every row keeps a 44px target.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-switch` | The `<label>` wrapper; clicking the text or track toggles the switch. |
| `<input type="checkbox" role="switch">` | Native input, visually hidden but focusable; it owns checked, disabled and the keyboard behavior. |
| `.ss-switch-track` | Presentational track with `aria-hidden="true"`; the thumb is its `::after`. |
| `.ss-switch-text`, `.ss-switch-title`, `.ss-switch-note` | Label line, strong title and muted explanation. |
| `data-variant` / `ss-switch--*` | `plain` (default), `row`, `tile`. |
| `data-size` / `ss-switch--*` | `md` (default) or `sm`; `small` and `medium` are accepted aliases. |
| `checked` / `disabled` | Persisted state; a disabled switch explains who can change it. |

## Variants, states and behavior

Plain puts the track before the label. Row and tile place the text first and the track at the inline
end with `order`, keep the label stable, and add a border; tile also aligns the track to the top of a
two-line explanation. On is the action fill, off is the border colour, and hover darkens only the off
track.

The colour hooks are `--ss-switch-color-on`, `--ss-switch-color-off`,
`--ss-switch-color-off-hover`, `--ss-switch-thumb-color` and `--ss-switch-thumb-shadow`; the size hooks
are `--ss-switch-track-inline`, `--ss-switch-track-block` and `--ss-switch-thumb-size`. A variant or a
project theme only sets these variables, so re-shaping a switch never touches the component source.

The reference shows plain, row and tile, both sizes, on and off, disabled and a focus note. Focus is
drawn on the track from `input:focus-visible + .ss-switch-track`, so it is visible even though the
input is clipped. Space toggles natively; no key handler is needed or provided. If the adapter's save
fails, restore the previous position and announce the error — never leave the track showing an
unsaved state.

## Accessibility

Keep the checked property as the single source of truth and do not add a conflicting `aria-checked`.
The accessible name comes from the wrapping label; the label names the setting and never changes to
"On"/"Off". The hidden input is clipped, not `display:none`, so it keeps focus and the native switch
semantics. Never rely on thumb position alone: colour, text and the programmatic state all agree. The
label keeps the inherited 1rem text so mobile browsers do not zoom, and the whole row is the target.

## Responsive and content rules

The track has a fixed inline size and the text takes the remaining space; both wrap at 320px. Keep the
explanation outside the track and to one or two short lines. Do not use a switch for a setting that
needs confirmation — that is a checkbox plus an explicit action. Marketing opt-ins must start off and
stay visibly separate from transactional messages.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-switch-track-inline` | `2.75rem` (`sm`: `2.25rem`) | Track width; the thumb travel follows it. |
| `--ss-switch-track-block` | `1.5rem` (`sm`: `1.25rem`) | Track height. |
| `--ss-switch-thumb-size` | `1.125rem` (`sm`: `.9375rem`) | Thumb diameter. |
| `--ss-switch-gap` | `--ss-space-3` (`sm`: `--ss-space-2`) | Space between track and label. |
| `--ss-switch-radius` | `--ss-radius-control` | Row and tile radius. |
| `--ss-switch-color-on` | `--ss-color-action` | Track fill when on; also the selected tile border. |
| `--ss-switch-color-off` | `--ss-color-border` | Track fill when off. |
| `--ss-switch-color-off-hover` | `--ss-color-text-muted` | Off track on hover. |
| `--ss-switch-thumb-color` / `--ss-switch-thumb-shadow` | `--ss-color-surface` / `--ss-shadow-subtle` | Thumb paint. |
| `--ss-switch-padding-block` / `--ss-switch-padding-inline` | row `space.3`/`space.4`, tile `space.4` | Row and tile padding; `sm` sets `space.2`/`space.3`. |

## Dependencies and adoption

`checkbox` provides the shared form foundations and tokens; the switch keeps its own track and thumb.
No JavaScript. The platform adapter owns persistence, optimistic updates, rollback on failure and any
confirmation copy.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1040)
