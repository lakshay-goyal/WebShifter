---
id: field
title: Field wrapper
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Field wrapper

Group a control with its label, help text and validation message.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/field-reference.html) · [CSS](reference/field.css) · [Metadata](field.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** every data-entry control — the field owns the label, help line, optional tag and validation message, and keeps their ids connected to the control.

**Avoid:** using a placeholder as the label, and putting several unrelated controls in one field.

| Need | Variant |
| --- | --- |
| The default for every form | `stacked` |
| One question on a tinted panel inside a long form | `inset` |
| Short labels in dense address or account forms | `horizontal` (stacks below 30rem) |
| A control that failed validation | `data-state="error"` + `aria-invalid` |
| A control the shopper cannot change | `data-state="disabled"` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-field` | Grid wrapper; a `fieldset.ss-field` also carries the group border and padding. |
| `.ss-field-label`, `.ss-field > label`, `.ss-field > legend` | The question; `for` points at the control id. Legend is used for radio and checkbox groups. |
| `.ss-field-control` | Optional wrapper holding the control plus its help and error; required by the `horizontal` layout. |
| `.ss-field-help` | Persistent guidance; colour from `--ss-field-help-color`. |
| `.ss-field-error` | Specific correction with an optional icon; pair with `aria-invalid` and `aria-describedby`. |
| `.ss-field-optional` | Small tag beside the label for the exception, when required is the default. |
| `data-state="error|disabled"` | Field-level state; error colours the question, disabled mutes label and help. |

## Variants, states and behavior

Stacked places label, control, help and error in one column with `--ss-field-gap`. Inset adds a
bordered, tinted panel. Horizontal uses a two-column grid with the label in the first column; below
30rem it collapses to stacked, so a label is never squeezed into a fixed narrow column.

The reference demonstrates each layout plus error, disabled and optional states. Help and error
elements are always present in the DOM for the field that needs them — the error message is only
rendered when it is true, because an empty error region is noise for assistive technology.

Fields do not validate anything themselves. The application keeps entered values after a failed
submit, marks the failing controls, moves focus to the first one and clears the message as soon as
the value becomes valid.

## Accessibility

Associate the label with `for`, and describe the control with `aria-describedby` listing the help and
the error ids in that order. Keep the error specific and actionable ("Add the remaining digits…",
not "Invalid input"). Required is native `required` plus visible wording such as the optional tag's
absence. A disabled control leaves the tab order, so the field must explain who can change it.

## Responsive and content rules

Labels and messages wrap above the control; no fixed-width label column at any breakpoint. Help text
may be one or two short sentences. Never rely on colour alone: the error message states what to fix,
and `aria-invalid` carries the state programmatically.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-field-gap` | `--ss-space-2` | Space between label, control, help and error. |
| `--ss-field-help-color` | `--ss-component-field-color` | Help, optional tag and disabled label. |
| `--ss-field-error-color` | `--ss-color-danger` | Error question, message and icon. |
| `--ss-field-radius` | `--ss-radius-control` | Inset panel and fieldset radius. |

## Dependencies and adoption

`text-input` supplies the control surface; the field styles the wrapper only, so it also wraps
`select`, `textarea`, `checkbox` and radio groups. `quantity-selector`, `search-input` and the form
patterns reuse the same classes. The platform adapter owns validation timing, server errors, focus
management and any inline async check.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-810)
