---
id: avatar
title: Avatar
type: component
status: reference
version: 0.4.0
tags: [design-system, content]
---
# Avatar

Represent a person or organization near their identity.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/avatar-reference.html) · [CSS](reference/avatar.css) · [Metadata](avatar.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** review author rows, account menus, saved addresses, team lists and customer-proof rows where a face or logo helps recognition.

**Avoid:** substituting an image for a readable person name, or showing an avatar as the only way to identify an account.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| People: reviews, comments, account menus | `circle` (default) | Verified purchase · Rita Chen |
| Teams, brands and partner logos | `square` | Studio team, Fulfilment partner |
| Customer-proof row with a +N chip | `group` (`ss-avatar-stack` + `.ss-avatar-more`) | Trusted by 12,000+ shoppers |
| Dense list or table row | `data-size="xs|sm"` | Order timeline, review list |
| Account header or profile block | `data-size="lg|xl"` | Signed in · Alex Morgan |
| Presence next to a name or control | `data-status` dot | Online, away, busy, offline |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-avatar--*` | `circle` (default), `square` (uses `--ss-radius-control`) or `group`, the stacked composition on `.ss-avatar-stack` (alias `ss-avatar--group`). |
| `data-size` / `ss-avatar--*` | `xs` 1.5rem, `sm` 2rem, `md` 3rem (default), `lg` 4rem, `xl` 5rem. Text and status dot scale with the size. |
| `data-status` / `ss-avatar--*` | Optional `online`, `away`, `busy`, `offline` dot drawn by `::after`; decorative only. |
| initials | One or two characters from the display name, hidden from assistive technology when a visible name is adjacent. |
| image | `<img>` filling the avatar, `object-fit: cover`, radius inherited. Use `alt=""` when the name is visible. |
| `.ss-avatar-stack` | Group container: direct children overlap by `--ss-avatar-stack-overlap` and carry a surface ring. |
| `.ss-avatar-more` | The +N chip for "12k+ customers" proof; same size hooks as the avatars, tabular figures, pill or square. |
| name | Visible nearby; required for any meaningful identity. |

## Variants, states and behavior

Shape, size and color are independent hooks: the variant rule sets `--ss-avatar-radius`, the size
rules set `--ss-avatar-size`, `--ss-avatar-font-size` and `--ss-avatar-status-size`, and the base
rule reads all of them with theme-token fallbacks. The group variant is a composition: later
siblings overlap earlier ones (`--ss-avatar-stack-overlap`, default −25% of the avatar size) and
draw a `--ss-avatar-ring`-wide ring in `--ss-avatar-ring-color` so each face stays separated;
`.ss-avatar-more` closes the row with a count chip painted from `--ss-avatar-more-background` and
`--ss-avatar-more-color`.

The status dot is a decorative pseudo-element ringed with `--ss-avatar-status-ring-color`, so it
stays legible over both initials and photography; because a color-only dot is not perceivable by
everyone, the same state must exist as text or as a labelled control. The avatar itself never
receives focus, hover or disabled styling — when it opens a menu it belongs inside a labelled
button or link, and that control owns the states. Initials remain the fallback whenever no image
exists, and the adapter swaps in initials when an image fails to load; the reference demonstrates
circle, square, group with the more chip, all five sizes, the image slot, the four status values,
the initials fallback and a long name that wraps at 320px.

## Accessibility

Hide redundant initials or image alternatives with `aria-hidden="true"` when the adjacent text
already names the person; keep a real alternative when the avatar is the only identity. A stack
that is purely decorative should be hidden and have its number carried by visible copy; a
standalone stack gets `role="img"` with a short label. Status dots must repeat information that is
available elsewhere. Do not rely on the avatar alone for differentiating accounts in a list, and
never render a decorative count the platform does not actually have.

## Responsive and content rules

The avatar keeps a fixed, hook-driven size while names wrap; never grow the avatar to fit a long
name. Two initials are the practical maximum before the copy starts to look like a logotype. Keep
one shape per list, and do not crop an essential part of a brand mark with the circle variant.
Stacks stay a single row: cap the visible faces at three or four plus the more chip instead of
letting the row overflow at 320px.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-avatar-size` | `3rem` | Width and height; each `data-size` sets its own step. |
| `--ss-avatar-radius` | `--ss-radius-pill` | Circle radius; the square variant sets `--ss-radius-control`. |
| `--ss-avatar-background` | `--ss-component-avatar-background` | Initials fill. |
| `--ss-avatar-color` | `--ss-component-avatar-color` | Initials color. |
| `--ss-avatar-font-size` | `--ss-type-small` | Initials size; each size step sets its own. |
| `--ss-avatar-status-color` | `--ss-color-text-muted` | Status dot; each `data-status` value sets its own tone. |
| `--ss-avatar-status-size` | `.625rem` | Status dot diameter; each size step sets its own. |
| `--ss-avatar-status-ring-color` | `--ss-color-surface` | Ring around the status dot. |
| `--ss-avatar-stack-overlap` | `-25%` of the avatar size | Inline overlap between stacked avatars. |
| `--ss-avatar-ring` / `--ss-avatar-ring-color` | `--ss-border-strong` / `--ss-color-surface` | Separation ring on stacked avatars. |
| `--ss-avatar-more-background` / `--ss-avatar-more-color` | `--ss-color-surface-subtle` / `--ss-color-text-muted` | The +N chip paint. |
| `--ss-avatar-more-font-size` | `--ss-avatar-font-size` | The +N chip label size. |

## Dependencies and adoption

`cluster` supplies the wrapping row used for avatar-plus-name layouts in the reference. No
JavaScript. The platform adapter owns image URLs, uploads, fallback when an image 404s, the mapping
from a real presence state to `data-status`, and the real value behind any `.ss-avatar-more` count.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1552)
