---
id: date-input
title: Date input
type: component
status: reference
version: 0.4.0
tags: [design-system, forms]
---
# Date input

Collect a calendar date using native browser controls.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/date-input-reference.html) · [CSS](reference/date-input.css) · [Metadata](date-input.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** delivery and pickup dates, rental start and end dates, release windows, return or repair collection dates, an "arrives by" filter.

**Avoid:** time-of-day, recurring schedules or instant timestamps; a date input carries no timezone. Avoid it when the platform's native picker is unreliable in the target browser — provide a typed fallback through the adapter instead of hand-rolling a calendar.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Date field in a standard form or checkout step | `outline` (default) | Preferred delivery date |
| Date on a tinted panel, summary or returns drawer | `filled` | Return the parcel by |
| Dense booking line that should stay light | `underline` | Rental start |
| Bounded window | any variant + `min` / `max` + written help | Latest available date |
| Missing or invalid value | `aria-invalid="true"` + danger message | Choose a date on or after 20 Oct 2026 |
| Value outside `min`/`max` | native `:out-of-range` | The latest available date is 30 Nov 2026 |
| Choice temporarily closed | `disabled` + explanation | — |

Sizes are `sm`, `md` (default) and `lg`, inherited from the shared text-input axis (`data-size` / `ss-input--*`). Checkout uses `md` or `lg`; `sm` is for dense filter rows.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-input--outline\|filled\|underline` | Shared text-input variant; default is `outline`. |
| `data-size` / `ss-input--sm\|lg` | `md` is the default; `sm` and `lg` come from the shared input axis. |
| `class` | `ss-input ss-date` — `ss-date` carries the indicator styling and the touch guards only. |
| `type="date"` | Keep the native control; do not rebuild the calendar. |
| `value` / `min` / `max` | ISO `yyyy-mm-dd`; the rendered format follows the browser locale. |
| `id` + `<label for>` | Required visible label; never rely on the placeholder text. |
| help slot | `.ss-date-help` (also carries `.ss-field-help`) under the control; `.ss-input-error` when the message explains an error. |

## Variants, states and behavior

The three appearances are the shared input variants; the date input adds tabular numerals and a
platform-indicator treatment (opacity, pointer cursor and a dimmed disabled indicator, where the browser
exposes `::-webkit-calendar-picker-indicator`). The reference shows every variant and size plus
chosen, bounded, out-of-range, invalid and disabled states.

States are native: empty, chosen, focus-visible (the shared 3px outline), invalid (danger border plus
message), out-of-range (the browser refuses the value and `:out-of-range` paints the danger border;
state the window in words) and disabled. Keyboard entry in the locale's order, the picker and clear
behavior belong to the browser, so keep the input untouched. Dates are calendar days, not instants:
never mix them with UTC timestamps — validate availability, blackout dates and business rules on the
server.

## Accessibility

A visible label is required; a format hint helps when the locale order is ambiguous. Link the help and
error text with `aria-describedby`. Do not remove the native picker indicator or hide the field behind a
custom calendar that keyboard users cannot reach. Announce an accepted date through the surrounding form
status, not through colour alone.

## Responsive and content rules

The control fills its container and never overflows at 320px; the platform decides the rendered field
width. Keep help text to one or two lines. On coarse pointers the date field is at least 48px tall
(`3rem`, `lg` stays `3.25rem`) and a `sm` field bumps back to 16px text, so iOS never zooms on focus —
checkout dates keep at least 16px text and a 48px target. If the picker is unsupported or the business
needs a narrow window, explain the accepted range in the label or help text rather than relying on the
picker's own constraints.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-date-gap` | `--ss-space-2` | Space between label, control and help text. |
| `--ss-date-indicator-opacity` | `.65` | Opacity of the platform calendar indicator. |

Shape, fill, border and text colour come from the shared `text-input` hooks (`--ss-input-radius`,
`--ss-input-background`, `--ss-input-border-color`, `--ss-input-padding-x`,
`--ss-input-min-block-size`); sizes use the same shared axis. The coarse-pointer guards above are
component-local rules, not hooks.

## Dependencies and adoption

`text-input` (shared variants, sizes and states). No JavaScript. The only local class is `.ss-date-help`,
so an exported fragment stays styled without the field wrapper; it is applied next to `.ss-field-help`
for convention. The platform adapter owns availability windows, blackout dates, server validation,
locale handling and any typed-date fallback for browsers with limited native support.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1114)
