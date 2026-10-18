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

## Choose this component

**Use:** Notes, messages and descriptions.

**Avoid:** Code editors, rich text or short single values.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`text-input`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-892)
