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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Names, email, phone, URLs and short identifiers.

**Avoid:** Multiline descriptions or constrained choices.

## Anatomy and inputs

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

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-844)
