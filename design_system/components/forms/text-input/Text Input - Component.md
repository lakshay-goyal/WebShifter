---
id: text-input
title: Text input
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Text input

Capture a short single-line value with native form semantics.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/text-input-reference.html) · [CSS](reference/text-input.css) · [Metadata](text-input.component.json)

## Choose this component

**Use:** Names, email, phone, URLs and short identifiers.

**Avoid:** Multiline descriptions or constrained choices.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| name / value | Stable form key; value belongs to application state. |
| type | text, email, tel, url, password or number when appropriate. |
| autocomplete | Purpose-specific browser hint. |
| disabled / readonly | Choose based on whether value should submit. |

## Variants, states and behavior

Default, focus, readonly, disabled and invalid; shared field wrapper supplies messages. A password reveal is a separate labelled toggle.

Native editing and form submission. Validate on the server as well as in the UI. Preserve autocomplete and paste.

## Accessibility

Provide a persistent label and descriptive errors. Use inputmode for numeric keyboards without discarding leading zeroes in identifiers.

## Responsive and content rules

Width is fluid and min-inline-size:0. Do not impose arbitrary short max lengths on names.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-input-radius` | `--ss-radius-control` |
| `--ss-input-background` | `--ss-color-surface` |
| `border / padding` | `--ss-color-border / --ss-control-padding-x` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
