---
id: toast
title: Toast
type: component
status: reference
version: 0.1.0
tags: [design-system, feedback]
---
# Toast

Announce a noncritical result without moving focus.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/toast-reference.html) · [CSS](reference/toast.css) · [Metadata](toast.component.json)

## Choose this component

**Use:** Background save or copy completion.

**Avoid:** Errors needing correction, expiring undo or critical payment outcomes.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| message | Short outcome. |
| dismiss | Explicit close action. |

## Variants, states and behavior

Hidden and visible. Reference persists until dismissed rather than using an arbitrary timeout.

Trigger updates a pre-existing live status region. Dismiss hides the message and returns focus to the trigger in this isolated reference.

## Accessibility

Use role=status on the message; keep close button outside the live region. Never move focus into a toast automatically.

## Responsive and content rules

Reference remains in flow. Fixed placement needs safe-area, zoom and obstruction checks in the project.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-toast-width` | `28rem` |
| `background / border` | `--ss-color-surface / --ss-color-border` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`button`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [toast.js](reference/toast.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.
