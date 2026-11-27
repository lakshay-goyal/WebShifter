# Self-hosted storefront fonts

Every store picks a **display** face (`font_display`, headings and display type)
and a **body** face (`font_body`) in Agency Admin → Storefront settings. Both
are IDs from the registry in `packages/commerce-core/src/fonts.ts`; settings
can never inject an arbitrary family, URL or CSS.

| ID | Family | Roles | File | Licence |
| --- | --- | --- | --- | --- |
| `inter` (default) | Inter | display, body | `inter/inter-variable.woff2` (100–900) | OFL-1.1 |
| `bricolage-grotesque` | Bricolage Grotesque | display, body | variable 200–800 | OFL-1.1 |
| `dm-sans` | DM Sans | display, body | variable 100–1000 | OFL-1.1 |
| `space-grotesk` | Space Grotesk | display, body | variable 300–700 | OFL-1.1 |
| `fraunces` | Fraunces | display, body | variable 100–900 | OFL-1.1 |
| `dm-serif-display` | DM Serif Display | display | 400 | OFL-1.1 |
| `anton` | Anton | display | 400 | OFL-1.1 |
| `shrikhand` | Shrikhand | display | 400 | OFL-1.1 |
| `system-sans` / `system-serif` / `system-mono` | platform faces | display, body | none | system |

Files are latin-subset woff2 from the upstream OFL releases (via Fontsource);
each folder keeps its `LICENSE`. The WordPress block theme ships the same IDs
under `wordpress/themes/agency-block-theme/assets/fonts/`.

## How loading works

- `root.tsx` emits `@font-face` rules (with `font-display: swap`) and
  `<link rel="preload" as="font" crossorigin>` **only for the two selected
  faces**, display first because it is usually part of the LCP heading.
- `settingsCss()` emits no `--font-*` override when both choices equal the
  defaults, so the token stack in `app/tokens.css` (Inter first) applies.
- Fallback: every stack ends in platform fonts and a generic family, so a
  missing or blocked file degrades to a readable system face, never to the
  browser's default serif.
- The retired `font` setting (`sans-serif | serif | monospace`) still reads
  back: it maps to `inter`, `system-serif` or `system-mono`.

## Add a client font

1. Licence: only SIL Open Font License 1.1 (or a font the client has a written
   web-embedding licence for, recorded in `context/`). Never commit a font
   without its licence file.
2. Add `public/fonts/<id>/<id>-variable.woff2` (or `<id>-<weight>.woff2`) as a
   latin-subset woff2 (subset further for the client's languages if needed)
   plus `LICENSE`.
3. Register it in `FONT_REGISTRY` with `roles` (`display` only for poster or
   script faces that are unreadable as body text), a fallback stack ending in a
   generic family and the `weight` range.
4. Add the same ID and file to the WordPress theme (`assets/fonts/` and its
   `theme.json` `fontFace`) if the client is on both platforms.
5. `bun test packages/commerce-core` verifies the file exists, is woff2, and has
   an OFL licence beside it.
