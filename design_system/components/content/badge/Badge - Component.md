---
id: badge
title: Badge
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Badge

Attach a short status or category to an item.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/badge-reference.html) · [CSS](reference/badge.css) · [Metadata](badge.component.json)

## Choose this component

**Use:** Order states, counts and compact metadata.

**Avoid:** Primary actions or conveying meaning only through color.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
