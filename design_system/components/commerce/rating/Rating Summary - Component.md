---
id: rating
title: Rating summary
type: component
status: reference
version: 0.1.0
tags: [design-system, commerce]
---
# Rating summary

Summarize genuine review scores and counts.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/rating-reference.html) · [CSS](reference/rating.css) · [Metadata](rating.component.json)

## Choose this component

**Use:** Products with real review data.

**Avoid:** Invented ratings, undisclosed sample proof or an editable rating input.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| score / maximum | Valid numeric aggregate. |
| count | Real review count. |
| destination | Link to reviews if present. |

## Variants, states and behavior

Rated and no-reviews; hide decorative stars for empty counts.

Link navigates to review content. Editable rating controls require a radio-group contract.

## Accessibility

Provide full text score and count. Stars are decorative and hidden from assistive technology.

## Responsive and content rules

Keep the text readable when stars are unavailable. Localize plural forms.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `star color` | `--ss-color-action` |
| `size` | `--ss-type-body` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
