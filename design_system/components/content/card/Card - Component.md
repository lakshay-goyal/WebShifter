---
id: card
title: Card
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Card

Group a coherent unit of content and optional actions.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/card-reference.html) · [CSS](reference/card.css) · [Metadata](card.component.json)

## Choose this component

**Use:** Service summaries, records and editorial previews.

**Avoid:** Wrapping every paragraph in a bordered box.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| heading | Meaningful heading at the surrounding level. |
| body / media | Optional content slots. |
| actions | Explicit links or buttons. |

## Variants, states and behavior

Plain, bordered and raised are composition choices. Reference shows bordered with optional local shadow.

Container is not inherently interactive. Keep nested actions independent; do not nest buttons in links.

## Accessibility

Use article only for independently meaningful content. Heading and link text describe the item.

## Responsive and content rules

Cards stretch with content. Keep action alignment in a grid without truncating descriptions.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-card-padding` | `--ss-card-padding` (semantic token, overridable locally) |
| `--ss-card-radius` | `--ss-radius-card` |
| `--ss-card-shadow` | `none` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
