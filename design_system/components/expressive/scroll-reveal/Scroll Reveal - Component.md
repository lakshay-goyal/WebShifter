---
id: scroll-reveal
title: Scroll reveal
type: component
status: reference
version: 0.5.0
tags: [design-system, expressive]
---
# Scroll reveal

Progressive-enhancement entrance animation: content is fully visible without JS, and rises, fades or scales in on scroll only when motion is allowed.

[Category index](../Expressive%20-%20Component%20Library.md) · [Runnable HTML](reference/scroll-reveal-reference.html) · [CSS](reference/scroll-reveal.css) · [JavaScript](reference/scroll-reveal.js) · [Metadata](scroll-reveal.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** below-the-fold storytelling blocks, benefit grids, lookbook tiles, testimonial sets — sparingly, one rhythm per page.

**Avoid:** the hero and anything above the fold, prices, purchase controls, forms, error messages, navigation.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `.ss-reveal` | Wrapper around real content; `data-reveal="rise|fade|scale"` (default rise). |
| `[data-reveal-stagger]` | Optional group; children get 80ms steps capped at six. |
| `data-reveal-armed` | Set by JS only when `IntersectionObserver` exists and `prefers-reduced-motion: no-preference`. |
| `data-revealed` | Set when 10% of the block enters the viewport, or when focus moves inside. Blocks already on screen at load are never armed, so they never fade in. |

## Variants, states and behavior

Without JS, without `IntersectionObserver` or with reduced motion the block is simply visible. Once armed, the hidden state is opacity/transform only (never `display`, `visibility` or `aria-hidden`). Each element is observed once and unobserved after reveal; `data-ss-ready` prevents double initialization. Theme motion personality changes duration and easing through `semantic.motion.*`.

## Accessibility

- Content is never removed from the accessibility tree; screen readers read it in place.
- Focus inside an unrevealed block reveals it immediately (`:focus-within` + `focusin`), so keyboard users never tab into invisible controls.
- Reduced motion: no arming, no transitions; the foundation reduced-motion rule also disables transitions.
- Contrast: unaffected after reveal; demo cards use the validated `feature-1`/`on-feature-1` pair.

## Responsive and content rules

Distance is a token (1.5rem), not a viewport fraction, so small screens do not see large jumps. Do not stagger more than six items.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-reveal-duration` | `--ss-motion-reveal-duration` | Transition time. |
| `--ss-reveal-distance` | `--ss-motion-reveal-distance` | Rise distance. |
| `--ss-reveal-delay` | `0ms` | Per-item delay. |

## Platform counterparts

Shopify kit: no shipped equivalent yet; implement as a small client hook with the same attributes. WordPress: a block-support attribute or wrapper class plus this script (planned).

## Dependencies and adoption

Shared tokens and `reference/scroll-reveal.js` (no dependencies). Load the script once per page, after content.
