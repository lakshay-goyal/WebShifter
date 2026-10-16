---
id: skeleton
title: Skeleton
type: component
status: reference
version: 0.1.0
tags: [design-system, feedback]
---
# Skeleton

Reserve space while actual content loads.

[Category index](../Feedback%20-%20Component%20Library.md) · [Runnable HTML](reference/skeleton-reference.html) · [CSS](reference/skeleton.css) · [Metadata](skeleton.component.json)

## Choose this component

**Use:** Predictable cards or rows with a short load.

**Avoid:** Permanent placeholders or a substitute for error and empty states.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| shape | Text lines and media block matching final layout. |
| busy | Set aria-busy on the loading region. |

## Variants, states and behavior

Loading only; replace atomically with content or a recoverable error.

Reference is static to avoid unnecessary motion. Application removes aria-busy after completion.

## Accessibility

Skeleton decoration is aria-hidden. Include one understandable loading label for the region.

## Responsive and content rules

Match expected dimensions to reduce layout shifts. Avoid fake text that assistive technology can read.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-skeleton-radius` | `--ss-radius-control` |
| `fill` | `--ss-color-surface-subtle` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
