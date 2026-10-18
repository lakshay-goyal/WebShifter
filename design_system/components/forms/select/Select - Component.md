---
id: select
title: Select
type: component
status: reference
version: 0.2.0
tags: [design-system, forms]
---
# Select

Choose one item from a native option list.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/select-reference.html) · [CSS](reference/select.css) · [Metadata](select.component.json)

## Choose this component

**Use:** Small or medium fixed lists such as sorting and country.

**Avoid:** Autocomplete search or large remote datasets.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| options | Stable value and human-readable label. |
| placeholder | Empty option only when no default is valid. |
| required | Reject empty selection if needed. |

## Variants, states and behavior

Empty, chosen, focused, invalid, disabled. Browser owns option popup styling.

Native keyboard and pointer selection. A change should not unexpectedly submit the form or navigate.

## Accessibility

Use a label; group related options with optgroup. Preserve native picker semantics.

## Responsive and content rules

Allow room for the native indicator. Avoid tiny popup typography and truncated business-critical option names.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `radius / color` | `Shared input tokens` |
| `--ss-select-padding-end` | `--ss-space-10` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`text-input`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-912)
