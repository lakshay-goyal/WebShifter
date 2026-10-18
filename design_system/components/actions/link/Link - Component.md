---
id: link
title: Link
type: component
status: reference
version: 0.3.0
tags: [design-system, actions]
---
# Link

Navigate to a resource with a meaningful destination.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/link-reference.html) · [CSS](reference/link.css) · [Metadata](link.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** navigation with a real URL — policies, categories, support, order tracking, end-of-rail calls to action.

**Avoid:** triggering actions or form submission; use the button component and style an anchor only when it truly navigates.

| Need | Variant |
| --- | --- |
| Link inside body copy | `inline` (underlined) |
| Header, footer and menu rows | `navigation` |
| Legal and secondary text that recedes | `subtle` |
| "View all products" style rail link | `cta` |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-link--*` | `inline` (default), `navigation`, `subtle`, `cta`. |
| `aria-current="page"` | Marks the active destination in menus and trails. |
| href | Required real destination; the platform adapter owns routing and locale prefixes. |
| label | Descriptive; never "click here". External destinations announce themselves in the label or adjacent copy. |

## Variants, states and behavior

Inline links are underlined by default so color is not the only signal. Navigation links rest as
plain text, underline on hover and bold-mark the current page. Subtle links recede to muted text
for legal areas. CTA links are bold and underline on hover; an arrow glyph may follow the label but
stays decorative and must not be the only direction cue.

Hover changes color (and underline where defined); focus-visible uses the shared foundation outline.
Visited styling is left to the platform defaults; the reference does not fabricate history states.

## Accessibility

Use `<a>` with a real `href`. Do not suppress the focus outline. Underlines satisfy WCAG 1.4.1 in
body copy; in menus, hover-only underlining is acceptable because the current item is also bolded.
Long localized URLs wrap with `overflow-wrap:anywhere`.

## Responsive and content rules

Menus wrap rather than clip; use `.ss-link-list` for row layouts. Keep labels short enough for a
320px viewport. In dense PDP policies, prefer one inline link per paragraph so tap targets stay
separated by at least 8px of text.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-link-color` | `--ss-color-action` | Resting color. |
| `--ss-link-color-hover` | `--ss-color-action-hover` | Hover color. |
| `--ss-link-underline-offset` | `.2em` | Underline distance. |

## Dependencies and adoption

Shared tokens and base styles only. The platform adapter owns URL generation, locale prefixes,
external-link handling and analytics.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-46)
