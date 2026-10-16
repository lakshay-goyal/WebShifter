---
id: avatar
title: Avatar
type: component
status: reference
version: 0.1.0
tags: [design-system, content]
---
# Avatar

Represent a person or organization near their identity.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/avatar-reference.html) · [CSS](reference/avatar.css) · [Metadata](avatar.component.json)

## Choose this component

**Use:** Account menus, comments and team lists.

**Avoid:** Substituting an image for a readable person name.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| image | Optional trusted URL and appropriate alt. |
| initials | Fallback from display name, never an identifier guarantee. |
| name | Visible nearby. |

## Variants, states and behavior

Image and initials fallback. The reference demonstrates initials; adapters handle image errors.

Decorative next to a visible name. Interactive avatar uses a labelled button or link wrapper.

## Accessibility

Hide redundant initials or image alt when the adjacent text names the person.

## Responsive and content rules

Fixed avatar size; let name wrap. Never crop essential text into the image.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-avatar-size` | `3rem` |
| `--ss-avatar-radius` | `--ss-radius-pill` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

`cluster`

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
