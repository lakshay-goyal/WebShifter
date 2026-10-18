---
id: badge
title: Badge
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Badge

Attach a short status or category to an item.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/badge-reference.html) · [CSS](reference/badge.css) · [Metadata](badge.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Order states, counts and compact metadata.

**Avoid:** Primary actions or conveying meaning only through color.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| label | Short explicit status. |
| tone | neutral, success, danger or warning. |

## Variants, states and behavior

Neutral and semantic tones. Badge is static; a removable tag is a different interactive variant.

Do not make status badges clickable unless the contract explicitly defines a link or filter.

## Accessibility

Keep status wording visible. Avoid redundant live regions when a parent already announces status.

## Responsive and content rules

Let long labels wrap. Localized text may need more than a pill width.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-badge-radius` | `--ss-radius-pill` |
| `padding / size` | `--ss-space-2 / --ss-type-small` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1530)
