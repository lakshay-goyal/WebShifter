---
id: empty-state
title: Empty state
type: component
status: reference
version: 0.2.0
tags: [design-system, feedback]
---
# Empty state

Explain why a region has no content and how to continue.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/empty-state-reference.html) · [CSS](reference/empty-state.css) · [Metadata](empty-state.component.json)

## Choose this component

**Use:** First use, no search matches or empty collections.

**Avoid:** Masking failed data loads.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| heading | Specific situation. |
| body | Reason or next step. |
| action | Relevant destination or command. |

## Variants, states and behavior

First use, filtered-empty and permission-limited need different wording. Error is a separate state.

Offer a useful recovery, such as clearing filters, rather than a dead end.

## Accessibility

Use a heading appropriate to surrounding hierarchy. Decorative art is hidden; status updates may announce the new result count.

## Responsive and content rules

Keep copy brief and centered within the region, not always the full viewport.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-empty-padding` | `--ss-space-12` |
| `heading font` | `--ss-font-heading` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`button`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1498)
