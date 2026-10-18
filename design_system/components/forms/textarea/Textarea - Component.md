---
id: textarea
title: Textarea
type: component
status: reference
version: 0.2.0
tags: [design-system, forms]
---
# Textarea

Capture multiline plain text.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/textarea-reference.html) · [CSS](reference/textarea.css) · [Metadata](textarea.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Notes, messages and descriptions.

**Avoid:** Code editors, rich text or short single values.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| rows | Default 5; content can expand. |
| name / maxlength | Business constraints, explained near control. |

## Variants, states and behavior

Default, focused, invalid, readonly and disabled inherit input styling.

Preserve newlines. A character counter, if added, updates without announcing every keystroke.

## Accessibility

Visible label and described limit. Do not disable resizing or paste.

## Responsive and content rules

Vertical resize remains available. Long unbroken content stays within the input.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-textarea-min-height` | `8rem` |
| `font / border` | `Shared input tokens` |

## Dependencies and adoption

`text-input`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-892)
