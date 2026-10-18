---
id: dialog
title: Modal dialog
type: component
status: reference
version: 0.2.0
tags: [design-system, overlays]
---
# Modal dialog

Ask for a bounded decision or focused task above the current page.

[Category index](../Overlays%20-%20Component%20Library.md) · [Runnable HTML](reference/dialog-reference.html) · [CSS](reference/dialog.css) · [Metadata](dialog.component.json)

## Choose this component

**Use:** Confirmation, brief editors and supporting details.

**Avoid:** Long multi-page workflows or routine inline feedback.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| title | Visible, linked with aria-labelledby. |
| trigger | Opens via showModal(), not the open attribute alone. |
| close | Explicit close or cancel action. |

## Variants, states and behavior

Closed and modal open. Escape cancels; actions may close only after their outcome is known.

Native dialog handles modal background and focus containment. Initial focus is explicit; close returns to the trigger. The reference avoids backdrop dismissal.

## Accessibility

Keep title visible; focus the least destructive action for confirmations. Do not add redundant aria-modal or manually trap native dialog focus.

## Responsive and content rules

Constrain to viewport and allow internal scrolling. Test long content with keyboard and zoom.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-dialog-width` | `--ss-overlay-width` |
| `radius / elevation` | `--ss-radius-overlay / --ss-shadow-raised` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`button`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. The JavaScript in [dialog.js](reference/dialog.js) implements the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [WAI modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Agency styling and composition are local decisions.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1870)
