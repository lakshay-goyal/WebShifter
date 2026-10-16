---
id: alert
title: Alert
type: component
status: reference
version: 0.1.0
tags: [design-system, feedback]
---
# Alert

Present contextual feedback that remains visible.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/alert-reference.html) · [CSS](reference/alert.css) · [Metadata](alert.component.json)

## Choose this component

**Use:** Validation summaries, warnings and success confirmation.

**Avoid:** Brief background updates better suited to status text.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| tone | info, success, warning or danger. |
| title / body | Concise outcome and useful next action. |

## Variants, states and behavior

Four tones share anatomy. Static references have no live role; newly inserted urgent errors may use role=alert.

Keep important messages until resolved or explicitly dismissed. Avoid repeated announcements on every rerender.

## Accessibility

Name the outcome in text. Use role=status for polite dynamic updates and role=alert only for urgent ones.

## Responsive and content rules

Allow multiple paragraphs or an error list. Links remain visible and text wraps.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-alert-radius` | `--ss-radius-control` |
| `tone background / text` | `--ss-color-*-subtle / --ss-color-*` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
