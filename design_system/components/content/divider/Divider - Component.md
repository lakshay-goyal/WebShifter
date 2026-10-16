---
id: divider
title: Divider
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Divider

Separate groups when spacing alone is insufficient.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/divider-reference.html) · [CSS](reference/divider.css) · [Metadata](divider.component.json)

## Choose this component

**Use:** Section boundaries and thematic breaks.

**Avoid:** Borders around every small item or layout controlled through repeated hr elements.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
