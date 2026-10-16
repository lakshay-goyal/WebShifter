---
id: select
title: Select
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`text-input`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
