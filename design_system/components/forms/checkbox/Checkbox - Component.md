---
id: checkbox
title: Checkbox
type: component
status: reference
version: 0.3.0
tags: [design-system, forms]
---
# Checkbox

Select independent choices or explicitly acknowledge a statement.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/checkbox-reference.html) · [CSS](reference/checkbox.css) · [Metadata](checkbox.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** independent options — filter rows, add-ons, opt-ins and single acknowledgements such as accepting a returns policy.

**Avoid:** mutually exclusive choices (use a radio group), an instantly applied setting (use `switch`) and long lists where a `select` is quieter.

| Need | Variant |
| --- | --- |
| Filter rows and dense option lists | `plain` (default) |
| One tinted selectable row inside a drawer or card | `soft` |
| A single opt-in card with a secondary line | `tile` |
| Partial selection in a group | native `input.indeterminate` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-choice` | The shared wrapper (also used by radio and variant-picker); it is a `<label>`, so the whole row toggles the box. |
| `data-variant` / `ss-choice--*` | `plain` (default), `soft`, `tile`. |
| `name` / `value` | Independent submission key; unchecked boxes are omitted from the request. |
| `checked` | Boolean state; the application keeps it in sync with the saved filters. |
| `input.indeterminate` | DOM property for a partial group; not an HTML attribute. |
| `.ss-choice-label` / `.ss-choice-note` | Title line and secondary note; the note is muted and never carries the decision alone. |
| `disabled`, `aria-invalid="true"` | Inactive option, and a required acknowledgement that is missing. |

## Variants, states and behavior

The three variants only change the surface around the control: plain keeps the box inline, soft adds
a tinted padded row, tile adds a border and room for a note. All of them show hover, focus-visible,
checked, disabled and invalid on the same painted checkbox, so behaviour does not change with the
surface.

Space toggles the focused box. A group may need synchronized logic: an application sets
`indeterminate` on the parent box, then clears it and updates the children when the parent is toggled.
The reference demonstrates checked, unchecked, disabled and an invalid acknowledgement, and explains
the script-only indeterminate state rather than faking it.

## Accessibility

Wrap the input and its text in one label so the click target includes the text. Group related choices
with `fieldset`/`legend`; the legend is the question. Custom painting keeps the native input as the
state source — never replace it with a click-only element, and never add `role="checkbox"` on top of a
real input. Invalid boxes carry `aria-invalid="true"` and describe the message id.

## Responsive and content rules

The label text wraps beside the box and the wrapper keeps `min-inline-size:0`, so long filter names
and translated text do not scroll the page. Keep notes to one line where possible. At 320px the tile
still shows the box, the title and the note in one column.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-choice-size` | `1.25rem` | Box size of the checkbox and radio control. |
| `--ss-choice-radius` | `--ss-radius-small` | Box corner radius; soft and tile wrappers reuse it. |
| `--ss-choice-background` | `--ss-color-surface` | Unchecked box fill. |
| `--ss-choice-note-color` | `--ss-color-text-muted` | Secondary note line. |

## Dependencies and adoption

`field` supplies the label, help and error layout; radio and variant-picker build on this wrapper, so
changing `.ss-choice` affects them too. The platform adapter owns filter state, the select-all logic,
consent requirements and persistence of the choice.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-932)
