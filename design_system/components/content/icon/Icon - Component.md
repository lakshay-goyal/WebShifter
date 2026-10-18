---
id: icon
title: Icon
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1572)
