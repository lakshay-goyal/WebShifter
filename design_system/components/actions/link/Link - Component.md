---
id: link
title: Link
type: component
status: reference
version: 0.1.0
tags: [design-system, actions]
---
# Link

Navigate to a resource with a meaningful destination.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/link-reference.html) · [CSS](reference/link.css) · [Metadata](link.component.json)

## Choose this component

**Use:** Pages, downloads, inline references and in-page sections.

**Avoid:** Commands that change local state.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| label | Describes destination in context. |
| href | Required destination; no javascript: URLs. |
| external | New tab is optional and announced when used. |

## Variants, states and behavior

Default, hover, focus and current-page states. Inline links stay underlined. A button-styled anchor remains a link.

Enter navigates. Browser open-in-tab, copy-link and history behavior must remain available.

## Accessibility

Keep destination understandable from surrounding text. Add aria-current="page" only for the current navigation destination.

## Responsive and content rules

Long URLs wrap with overflow-wrap. Avoid repeating “Read more” without a specific accessible name.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `color` | `--ss-color-action` |
| `text underline offset` | `0.2em; project style override` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
