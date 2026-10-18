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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Account menus, comments and team lists.

**Avoid:** Substituting an image for a readable person name.

## Anatomy and inputs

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

## Dependencies and adoption

`cluster`

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1552)
