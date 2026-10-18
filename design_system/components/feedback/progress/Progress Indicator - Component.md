---
id: progress
title: Progress indicator
type: component
status: reference
version: 0.2.0
tags: [design-system, feedback]
---
# Progress indicator

Show measurable task progress or an explicitly unknown duration.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/progress-reference.html) · [CSS](reference/progress.css) · [Metadata](progress.component.json)

## Choose this component

**Use:** Imports, uploads and processing.

**Avoid:** Artificial progress that implies server completion.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| value / max | Real progress when available. |
| label | Task name and visible count. |

## Variants, states and behavior

Determinate includes value; indeterminate omits it. Complete and failed outcomes use separate messages.

Application updates real values. Throttle announcements so each percentage change is not spoken.

## Accessibility

Use native progress with a label. Keep meaningful counts visible outside the element.

## Responsive and content rules

Progress expands with available width; labels wrap.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `accent-color` | `--ss-color-action` |
| `--ss-progress-height` | `0.75rem` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1432)
