---
id: image
title: Responsive image
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Responsive image

Display meaningful imagery with reserved space and appropriate alternatives.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/image-reference.html) · [CSS](reference/image.css) · [Metadata](image.component.json)

## Choose this component

**Use:** Product, editorial and brand imagery.

**Avoid:** Unlicensed reference images or text baked into images.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| src / alt | Required source and contextual alternative. |
| width / height | Intrinsic ratio to reserve layout. |
| srcset / sizes | Platform-generated renditions when available. |
| loading | Lazy below the fold; eager for critical lead images. |

## Variants, states and behavior

Loaded, missing and failed. The sample asset is a local illustration; production needs intentional fallback handling.

Browser handles responsive selection and loading. Do not mark every image high priority.

## Accessibility

Alt describes useful content; decorative images use empty alt. Caption adds context rather than repeating alt.

## Responsive and content rules

Set aspect ratio and object-position per composition. Avoid cropping defining product features.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-image-ratio` | `4 / 3` |
| `--ss-image-fit` | `cover` |
| `--ss-image-radius` | `--ss-radius-card` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
