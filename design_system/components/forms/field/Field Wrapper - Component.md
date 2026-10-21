---
id: field
title: Field wrapper
type: component
status: reference
version: 0.5.0
tags: [design-system, forms]
---
# Field wrapper

Group a control with its label, help text and validation message.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/field-reference.html) · [CSS](reference/field.css) · [Metadata](field.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** every data-entry control — the field owns the label, help line, optional tag, character counter and validation message, and keeps their ids connected to the control.

**Avoid:** using a placeholder as the label, and putting several unrelated controls in one field.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| The default for every form | `stacked` | Email address · Order confirmations go to this address |
| One question on a tinted panel inside a long form | `inset` | Delivery address · Used for this order only |
| Short labels in dense address or account forms | `horizontal` (stacks below 30rem) | Postcode · Sets the delivery window estimate |
| Label and control on one row for dense checkout | `inline` | Order reference · Underscores are not part of the reference |
| A control that failed validation | `data-state="error"` + `aria-invalid` | Enter an email address such as name@example.com |
| A control the shopper cannot change | `data-state="disabled"` | Set by the account administrator |
| A check that passed | `data-state="success"` + `.ss-field-success` | Address verified — standard delivery is available |
| A limited free-text or personalisation value | `.ss-field-meta` + `.ss-field-counter` | Illustrative limit: 24 characters, printed exactly as typed |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-field` | Grid wrapper; a `fieldset.ss-field` also carries the group border and padding. |
| `.ss-field-label`, `.ss-field > label`, `.ss-field > legend` | The question; `for` points at the control id. Legend is used for radio and checkbox groups. |
| `.ss-field-control` | Optional wrapper holding the control plus its help and error; required by the `horizontal` layout and used beside an inline label. |
| `.ss-field-help` | Persistent guidance; colour from `--ss-field-help-color`. |
| `.ss-field-error` | Specific correction with an optional icon; pair with `aria-invalid` and `aria-describedby`. |
| `.ss-field-success` | Confirmation after a real check; same slot position as the error, success colour. |
| `.ss-field-optional` | Small tag beside the label for the exception, when required is the default. |
| `.ss-field-meta` | Row that places help text and the counter on one line (wraps when narrow). |
| `.ss-field-counter` | Character count with `font-variant-numeric: tabular-nums`; add `data-state="limit"` (or `.ss-field-counter--limit`) at the limit. |
| `data-state="default\|error\|disabled\|success"` | Field-level state; error colours the question plus the plain control, disabled mutes label and help, success is expressed by `.ss-field-success` and the control's own `data-state="success"`. |

`.ss-field` is layout only: the label, help, counter and message elements are optional children, and the ids you wire with `for` and `aria-describedby` are what make the field accessible.

## Variants, states and behavior

Stacked places label, control, help and error in one column with `--ss-field-gap`. Inset adds a
bordered, tinted panel (`--ss-field-inset-padding`). Horizontal uses a two-column grid with the label
in `--ss-field-label-width`; below 30rem it collapses to stacked, so a label is never squeezed into a
fixed narrow column. Inline is a wrapping flex row: the label hugs its text and the control takes the
remaining space from a 10rem basis, so a long label wraps instead of crushing the control, and the
help, counter and messages wrap onto their own line underneath — use it for short labels in dense
checkout rows, not for long questions.

Message slots are always present in the DOM for the field that needs them — an error or success
message is only rendered when it is true, because an empty message region is noise for assistive
technology. The counter slot works the same way: render it only when a real `maxlength` exists and
keep the number honest.

Success is not decoration. Show `.ss-field-success` only after an authoritative check passed (address
lookup, stock re-check, coupon validation), with the same specific wording an error would use. The
field itself never validates, submits or clears anything.

## Accessibility

Associate the label with `for`, and describe the control with `aria-describedby` listing the help,
the counter and the message ids in reading order. Keep the error specific and actionable ("Add the
remaining digits…", not "Invalid input"). Invalid controls carry `aria-invalid="true"`; success is
not the absence of `aria-invalid` — announce the confirmation text as well. Required is native
`required` plus visible wording such as the optional tag's absence. A disabled control leaves the tab
order, so the field must explain who can change it.

The counter is not a live region per keystroke: update it visually and expose the remaining
characters through a polite status region only when the limit is close. Never rely on colour alone —
the message states what to fix or confirm, and `aria-invalid` carries the error state
programmatically.

## Responsive and content rules

Labels and messages wrap above the control; no fixed-width label column at any breakpoint. Help text
may be one or two short sentences. Inline and horizontal fields keep a real label: if a label must be
visually hidden, use the stacked layout or place the control in the second column explicitly. Error,
success and counter text stay outside the control so a long message never scrolls inside the input.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-field-gap` | `--ss-space-2` | Space between label, control, help, meta row and messages. |
| `--ss-field-help-color` | `--ss-component-field-color` | Help, optional tag and disabled label. |
| `--ss-field-error-color` | `--ss-color-danger` | Error question, message, icon and the plain control inside an error field. |
| `--ss-field-success-color` | `--ss-color-success` | Success message, icon and the plain control inside a success field. |
| `--ss-field-counter-color` | `--ss-field-help-color` | Character counter text. |
| `--ss-field-limit-color` | `--ss-color-danger` | Counter once `data-state="limit"` is set. |
| `--ss-field-label-width` | `minmax(4.5rem,7rem)` | First column of the horizontal layout. |
| `--ss-field-inline-gap` | `--ss-space-4` | Column gap between label and control in the inline layout. |
| `--ss-field-inline-label-cap` | `min(45%, 12rem)` | Maximum label width in the inline layout; the label wraps inside it instead of squeezing the control. |
| `--ss-field-radius` | `--ss-radius-control` | Inset panel and fieldset radius. |
| `--ss-field-inset-padding` | `--ss-space-4` | Padding of the inset panel. |

## Dependencies and adoption

`text-input` supplies the control surface; the field styles the wrapper only, so it also wraps
`select`, `textarea`, `checkbox` and radio groups. `quantity-selector`, `search-input` and the form
patterns reuse the same classes. The platform adapter owns validation timing, server errors, focus
management and any inline async check.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-810)
