---
id: avatar
title: Avatar
type: component
status: reference
version: 0.2.0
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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`cluster`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1552)
