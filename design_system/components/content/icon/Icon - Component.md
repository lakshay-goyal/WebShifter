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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Supporting labels and familiar controls.

**Avoid:** Decorative icons that add clutter or unclear standalone meanings.

## Anatomy and inputs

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

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1572)
