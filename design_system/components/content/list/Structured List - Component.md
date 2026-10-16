---
id: list
title: Structured list
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
