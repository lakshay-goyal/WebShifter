---
id: testimonial-set
type: pattern
status: reference
version: 0.5.0
---
# Testimonial set

Genuine, attributed quotes on colour cards or bands, with an optional rating.

[Pattern category](../Marketing%20-%20Pattern%20Library.md) · [Runnable composition](reference/testimonial-set-reference.html) · [Composition CSS](reference/testimonial-set.css)

Expressiveness: **expressive** · Industries: all · Mood: bold, playful, warm · Variants: `cards-row`, `stacked-bands`, `single-large-quote`

## Content and anatomy

`figure` + `blockquote` + `figcaption` per quote, optional rating using the rating component markup (`role="img"` wrapper with the score as its label; star glyphs `aria-hidden`).

Variants (`data-variant`):

- `cards-row`: colour cards with an ink border and hard offset shadow, slightly rotated by `--ss-rotate-card` (Aura Bora "Happy thoughts" style).
- `stacked-bands`: alternating feature-colour bands joined by an inline-SVG wave edge sized by `--ss-shape-divider-height` (Sound "What others say" style).
- `single-large-quote`: one quote at display-section size with a decorative quote mark.

## Flow and state ownership

Static content. Never autoplay or rotate quotes; if a project needs paging, use a user-controlled carousel with pause and visible controls.

## Failure and edge cases

No approved testimonials: omit the section. Do not invent people, outcomes, ratings or publications. Long quotes wrap; keep them under about 40 words for the large variant.

## Accessibility and motion

Attribution is visible text. Ratings expose one accessible score; decorative stars use the current text colour so they never fall below the card's contrast pair. Feature pairs are contrast-checked in every theme; the wave edge is `aria-hidden`.

## Kit counterparts

SH: `testimonial.tsx` and `reviews-section.tsx`; WP: `testimonial` component. This reference adds the colour-card, band and feature-quote art direction.

## Customize and adapt

Choose the brand, mode and density first. The look comes from theme tokens: feature colour pairs, `semantic.display.*`, `semantic.radius.feature`, `semantic.shape.*`, `semantic.rotate.*` and `semantic.motion.*` (see `themes/bold-dtc`, `themes/playful-pop`, `themes/furniture-warm`). Override those in a project theme rather than hard-coding colours. Change composition through a named variant when hierarchy changes. Preserve DOM reading order, labels and focus handling. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) and [platform adapters](../../../adapters/Platform%20Adapters%20-%20Overview.md).

## Acceptance

Passes axe WCAG 2.2 AA at 1280px and has no horizontal overflow at 320px in every shipped brand and mode. Also verify 200% text, long labels, keyboard operation, reduced motion and the actual platform editor/runtime. This reference does not imply a validated integration.

## Dependencies

- [rating](../../../components/commerce/rating/Rating%20Summary%20-%20Component.md)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)
