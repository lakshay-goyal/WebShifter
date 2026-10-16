---
id: stat
title: Metric card
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Metric card

Present a metric with its definition and comparison context.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/stat-reference.html) · [CSS](reference/stat.css) · [Metadata](stat.component.json)

## Choose this component

**Use:** Operational dashboards and genuine measured outcomes.

**Avoid:** Invented proof, unlabeled numbers or charts reduced to misleading totals.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`card`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
