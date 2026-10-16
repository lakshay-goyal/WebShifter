---
id: icon
title: Icon
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Icon

Provide a consistent vector symbol for a known concept.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/icon-reference.html) · [CSS](reference/icon.css) · [Metadata](icon.component.json)

## Choose this component

**Use:** Supporting labels and familiar controls.

**Avoid:** Decorative icons that add clutter or unclear standalone meanings.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| viewBox | Consistent 24 by 24 drawing space. |
| size | CSS controlled, default 1.25rem. |
| meaning | Hidden when redundant; text alternative when independent. |

## Variants, states and behavior

Icons inherit currentColor; selected and disabled appearance follows the parent control.

SVG is visual content. Put interaction on a native parent element.

## Accessibility

Use aria-hidden=true for decorative SVG. Meaningful standalone icons need role=img and a stable title association.

## Responsive and content rules

Scale uniformly; do not distort stroke proportions. Use licensed assets with provenance recorded.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-icon-size` | `1.25rem` |
| `--ss-icon-stroke` | `2` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
