---
id: stat
title: Metric card
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Metric card

Present a metric with its definition and comparison context.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/stat-reference.html) · [CSS](reference/stat.css) · [Metadata](stat.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Operational dashboards and genuine measured outcomes.

**Avoid:** Invented proof, unlabeled numbers or charts reduced to misleading totals.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| label / value | Named measure and formatted value. |
| period | Time window and timezone where relevant. |
| comparison | Baseline, direction and whether positive is good. |

## Variants, states and behavior

Available, stale, loading and unavailable. Do not show zero for missing data.

Formatting and aggregation belong to application data code; reference values are labelled sample data.

## Accessibility

Text explains trends without requiring arrow shapes or color perception.

## Responsive and content rules

Large values wrap or use approved compact units with full value available.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-stat-size` | `--ss-type-h2` |
| `surface / radius` | `Shared card tokens` |

## Dependencies and adoption

`card`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1790)
