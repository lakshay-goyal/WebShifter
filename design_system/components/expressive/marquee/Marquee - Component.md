---
id: marquee
title: Marquee
type: component
status: reference
version: 0.5.0
tags: [design-system, expressive]
---
# Marquee

Benefit or claim ribbon: static wrapping row by default, user-scrollable row, or opt-in autoplay with a visible pause control and reduced-motion fallback.

[Category index](../Expressive%20-%20Component%20Library.md) · [Runnable HTML](reference/marquee-reference.html) · [CSS](reference/marquee.css) · [JavaScript](reference/marquee.js) · [Metadata](marquee.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** 3–8 short, verified benefits or claims ("Plant-based", "Free delivery over USD 40") in a band between hero and products.

**Avoid:** announcements that must be read (use an alert or site banner), prices or offer terms, links the visitor must reach while it moves.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `section.ss-marquee` | `aria-label` names the group; `data-mode` and `data-tone`. |
| `.ss-marquee-viewport` | Static/scroll container; in `scroll` mode add `tabindex="0"` so keyboard users can scroll it. |
| `.ss-marquee-track` | Motion only: wraps the list and its repeat; target of `aria-controls`. |
| `.ss-marquee-list` / `.ss-marquee-item` | Real list of items; optional decorative `.ss-marquee-glyph` SVG. |
| `[data-marquee-repeat]` | Second copy for a seamless loop: `aria-hidden="true"` and `inert`; hidden unless running. |
| `[data-marquee-toggle]` | `<button hidden>` revealed by JS with `aria-pressed`, pause/resume labels from `data-pause-label` / `data-resume-label`. |

## Variants, states and behavior

- `static` (default): wraps and centres, no motion.
- `scroll`: one nowrap row with native overflow scrolling and proximity snap.
- `motion`: `marquee.js` sets `data-state="running"` only when `prefers-reduced-motion` is not `reduce` and there are at least two items; otherwise `static`. Hover and focus-within pause; the button toggles `paused`. It reacts to live changes of the motion preference and initializes once per root (`data-ss-ready`).

## Accessibility

- WCAG 2.2.2: autoplay has a visible, keyboard-operable pause button and stops on hover/focus; reduced motion and no-JS show the static list.
- Assistive technology reads the list once; the visual repeat is hidden and inert so its contents never receive focus.
- Contrast: every tone is a validated pair (`action`/`on-action`, `inverse`/`on-inverse`, `feature-n`/`on-feature-n`, `surface-subtle`/`text`). Focus rings switch to the tone ink on coloured tones.
- Scroll mode needs `tabindex="0"` on the viewport (axe `scrollable-region-focusable`).

## Responsive and content rules

Static mode wraps at 320px; scroll and motion clip inside the viewport so the page never overflows. Keep items to 1–5 words and never place essential links in motion mode.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-marquee-duration` | `--ss-motion-marquee-duration` (40s; 22s in bold-dtc) | Loop speed. |
| `--ss-marquee-gap` | `--ss-space-8` | Item gap. |
| `--ss-marquee-background` / `--ss-marquee-color` | tone | Paint. |
| `--ss-marquee-font` / `--ss-marquee-font-size` | heading / small | Item type. |
| `--ss-marquee-block-padding` / `--ss-marquee-inline-padding` | space-3 / space-4 | Padding. |

## Platform counterparts

Shopify kit: `Marquee` in `packages/components/src/patterns/marquee.tsx` (shipped; `mode` = `static|scroll|motion`, `tone` = `surface|muted|brand`). WordPress: `marquee` component (motion there only smooths user scrolling; autoplay is not implemented). This reference adds `inverse` and feature tones for colour-blocked pages; adapters may map them to custom tones.

## Dependencies and adoption

Shared tokens and `reference/marquee.js` (no dependencies). Claims must be verified client facts.
