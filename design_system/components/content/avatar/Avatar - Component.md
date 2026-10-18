---
id: avatar
title: Avatar
type: component
status: reference
version: 0.3.0
tags: [design-system, content]
---
# Avatar

Represent a person or organization near their identity.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/avatar-reference.html) · [CSS](reference/avatar.css) · [Metadata](avatar.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** review author rows, account menus, saved addresses and team lists where a face or logo helps recognition.

**Avoid:** substituting an image for a readable person name, or showing an avatar as the only way to identify an account.

| Need | Variant |
| --- | --- |
| People: reviews, comments, account menus | `circle` (default) |
| Teams, brands and partner logos | `square` |
| Dense list or table row | `sm` |
| Account header or profile block | `lg` |
| Presence next to a name or control | `data-status` dot |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-avatar--square` | `circle` (default) or `square`, which uses `--ss-radius-control`. |
| `data-size` / `ss-avatar--sm|lg` | `sm` 2rem, default 3rem, `lg` 4rem. Text scales with the size. |
| `data-status` / `ss-avatar--*` | Optional `online`, `away`, `busy`, `offline` dot drawn by `::after`; decorative only. |
| initials | One or two characters from the display name, hidden from assistive technology when a visible name is adjacent. |
| image | `<img>` filling the avatar, `object-fit: cover`, radius inherited. Use `alt=""` when the name is visible. |
| name | Visible nearby; required for any meaningful identity. |

## Variants, states and behavior

Shape and size are independent: the variant rule sets `--ss-avatar-radius`, the size rules set
`--ss-avatar-size` and the label size, and the base rule reads all of them with theme-token
fallbacks. The status dot is a decorative pseudo-element ringed with `--ss-color-surface`, so it
stays legible over both initials and photography; because a color-only dot is not perceivable by
everyone, the same state must exist as text or as a labelled control.

The avatar itself never receives focus, hover or disabled styling. When it opens a menu it belongs
inside a labelled button or link, and that control owns the states. The reference demonstrates
circle and square, all three sizes, the image slot, the four status values, the initials fallback
and a long name that wraps at 320px. Image loading failures fall back to initials in the adapter.

## Accessibility

Hide redundant initials or image alternatives with `aria-hidden="true"` when the adjacent text
already names the person; keep a real alternative when the avatar is the only identity. Status dots
must repeat information that is available elsewhere. Do not rely on the avatar alone for
differentiating accounts in a list.

## Responsive and content rules

The avatar keeps a fixed, hook-driven size while names wrap; never grow the avatar to fit a long
name. Two initials are the practical maximum before the copy starts to look like a logotype. Keep
one shape per list, and do not crop an essential part of a brand mark with the circle variant.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-avatar-size` | `3rem` | Width and height; `sm` sets 2rem, `lg` sets 4rem. |
| `--ss-avatar-radius` | `--ss-radius-pill` | Circle radius; the square variant sets `--ss-radius-control`. |
| `--ss-avatar-background` | `--ss-component-avatar-background` | Initials fill. |
| `--ss-avatar-color` | `--ss-component-avatar-color` | Initials color. |
| `--ss-avatar-status-color` | `--ss-color-text-muted` | Status dot; each `data-status` value sets its own tone. |

## Dependencies and adoption

`cluster` supplies the wrapping row used for avatar-plus-name layouts in the reference. No
JavaScript. The platform adapter owns image URLs, uploads, fallback when an image 404s, and the
mapping from a real presence state to `data-status`.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1552)
