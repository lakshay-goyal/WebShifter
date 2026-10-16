---
id: textarea
title: Textarea
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`text-input`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
