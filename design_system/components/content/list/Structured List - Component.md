---
id: list
title: Structured list
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Structured list

Present related content in a readable sequence.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/list-reference.html) · [CSS](reference/list.css) · [Metadata](list.component.json)

## Choose this component

**Use:** Feature lists, activity summaries and key-value details.

**Avoid:** Replacing proper tables for multidimensional comparisons.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| kind | ul for unordered, ol for sequence, dl for terms. |
| item | Clear label with optional secondary description. |

## Variants, states and behavior

Static or linked items. Selection and keyboard navigation require a separate listbox contract.

Native document reading order. Reference uses a description list for product attributes.

## Accessibility

Preserve semantic list elements. Do not add interactive roles to static lists.

## Responsive and content rules

Stack term/value pairs when narrow and allow long values to wrap.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-list-gap` | `--ss-space-3` |
| `separator` | `--ss-color-border` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1824)
