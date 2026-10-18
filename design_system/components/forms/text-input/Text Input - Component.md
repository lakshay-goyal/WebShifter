---
id: text-input
title: Text input
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-844)
