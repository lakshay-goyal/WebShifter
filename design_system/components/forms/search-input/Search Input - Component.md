---
id: search-input
title: Search input
type: component
status: reference
version: 0.1.0
tags: [design-system, forms]
---
# Search input

Enter and submit a query with a clear accessible name.

[Category index](../Forms%20-%20Component%20Library.md) · [Runnable HTML](reference/search-input-reference.html) · [CSS](reference/search-input.css) · [Metadata](search-input.component.json)

## Choose this component

**Use:** Catalog, content and application search.

**Avoid:** A full autocomplete combobox; that needs its own contract.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| query | URL query string owned by the route. |
| label | Visible query label. |
| action | Real search route in an adapter. |

## Variants, states and behavior

Empty, entered, submitting, results and no-results. Reference submits locally to an explanatory status.

Enter or the Search button submits. Keep query in the URL in production. Abort or ignore stale async responses.

## Accessibility

Use a search landmark with an accessible name. Announce result counts after submission without moving focus unnecessarily.

## Responsive and content rules

Stack button below the input on narrow screens; preserve long queries.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `gap` | `--ss-space-3` |
| `input / action` | `Shared input and button tokens` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`field`, `button`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [search-input.js](reference/search-input.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.
