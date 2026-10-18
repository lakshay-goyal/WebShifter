---
id: alert
title: Alert
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1362)
