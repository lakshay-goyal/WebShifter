---
id: divider
title: Divider
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Divider

Separate groups when spacing alone is insufficient.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/divider-reference.html) · [CSS](reference/divider.css) · [Metadata](divider.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Section boundaries and thematic breaks.

**Avoid:** Borders around every small item or layout controlled through repeated hr elements.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| meaning | hr for a thematic break; CSS border for decoration. |

## Variants, states and behavior

Horizontal only in the reference; decorative vertical separators belong to layout CSS.

No interaction. Preserve document structure through headings.

## Accessibility

Use native hr only when the break is meaningful; decorative rules should not add announcements.

## Responsive and content rules

Rule follows container width. Use logical margins for writing direction support.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-divider-color` | `--ss-color-border` |
| `--ss-divider-space` | `--ss-space-6` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1692)
