# Theme fonts

Self-hosted web fonts for the agency block theme. The browser never requests a
font from a third-party server. `fonts.json` is the registry. It uses the same
ids as the Shopify storefront font registry, so one art-direction brief names
the same typefaces on both platforms.

| id | Family | Role | File | Licence |
| --- | --- | --- | --- | --- |
| `inter` | Inter | body, display (default) | `inter/inter-variable.woff2` (100–900) | OFL-1.1 |
| `dm-sans` | DM Sans | body | `dm-sans/dm-sans-variable.woff2` (100–1000) | OFL-1.1 |
| `space-grotesk` | Space Grotesk | body, display | `space-grotesk/space-grotesk-variable.woff2` (300–700) | OFL-1.1 |
| `bricolage-grotesque` | Bricolage Grotesque | display | `bricolage-grotesque/bricolage-grotesque-variable.woff2` (200–800) | OFL-1.1 |
| `fraunces` | Fraunces | display | `fraunces/fraunces-variable.woff2` (100–900) | OFL-1.1 |
| `dm-serif-display` | DM Serif Display | display | `dm-serif-display/dm-serif-display-400.woff2` | OFL-1.1 |
| `anton` | Anton | display | `anton/anton-400.woff2` | OFL-1.1 |
| `shrikhand` | Shrikhand | display | `shrikhand/shrikhand-400.woff2` | OFL-1.1 |

Each folder ships the font's `LICENSE` (SIL Open Font License 1.1, copyright
held by the authors named in the file). The files are the Latin subsets
published by Fontsource. Keep the licence next to the font when you copy one.

## Where the fonts are used

- `theme.json` registers the default `body` family as Inter with a `fontFace`.
  The `display` family uses the same Inter face. Headings use the `display`
  slug, so a style variation or client token can swap every heading at once.
- `theme.json` also lists every font in `fonts.json` as its own family, after
  `body`, `display` and `mono`. The slug is the font id, such as `dm-sans` or
  `dm-serif-display`. A merchant can pick any of them for headings, body text
  or buttons in Site Editor → Styles → Typography. So any display font can go
  with any body font. The design-token generator builds this list from
  `fonts.json`, so do not edit it by hand in `theme.json`.
- Each file gets one `@font-face` rule. The browser only downloads a font a
  page really uses.
- `styles/*.json` style variations (Bold DTC, Editorial, Playful, Poster)
  each redefine `body`, `display` and `mono` with their own `fontFace`
  entries. A chosen variation replaces the theme's font list, so the Site
  Editor then offers only that variation's pair (plus fonts added through the
  Font Library).
- `inc/expressive.php` (`agency_theme_preload_fonts`) reads the active global
  styles: the font family of headings, h1–h6, buttons and body text. It
  preloads one woff2 file per font in use (the face that covers weight 400),
  at most three. If the styles cannot be read, it preloads the `display` and
  `body` fonts, as before. `tests/php/font-preload.php` covers this.

## Add a client font

1. **Licence first.** Use fonts under the SIL Open Font License (OFL-1.1) only, unless
   the client gives a written web-font licence that covers self-hosting. Record
   the licence in `context/` with the brand assets. Never ship a font that has
   unknown rights.
2. **Get a woff2 file with a Latin subset.** Prefer one variable file (`wght` axis) over
   several static weights. Keep each file under about 60 KB where you can.
3. **Add the files.** Put them in `assets/fonts/<id>/<id>-variable.woff2` (or
   `<id>-<weight>.woff2`), along with the font's `LICENSE`.
4. **Register the font.** Add an entry to `fonts.json` and add the same id to the Shopify
   registry when the client runs both platforms. Then run
   `node packages/design-tokens/bin/generate.mjs` and
   `node packages/design-tokens/bin/apply-theme.mjs`. The font now shows up in
   Site Editor → Styles → Typography.
5. **Use the font.** Either:
   - set it in a client style variation (`styles/<client>.json`): put
     `settings.typography.fontFamilies` on the `display`/`body` slugs with
     `fontFace: [{ "fontFamily": "...", "fontWeight": "100 900",
     "fontStyle": "normal", "fontDisplay": "swap",
     "src": ["file:./assets/fonts/<id>/<file>.woff2"] }]`, or
   - set `font.display` / `fontFace.display` in the client design tokens
     (`packages/design-tokens`). The generator only accepts
     `file:./assets/fonts/<id>/<file>.woff2` sources. Then run
     `node packages/design-tokens/bin/apply-theme.mjs`.
6. **Check it.** Run `bun run check`. `tests/cli/expressive-kit.test.mjs` fails
   when a `fontFace` in `theme.json` or `styles/*.json` points at a file that is
   missing.

## Fallback behaviour

Every family declares a full system fallback stack after the web font. Every
face uses `font-display: swap`. Text renders at once in the fallback and
swaps in when the woff2 arrives. If a file is missing or blocked, the page keeps
the fallback stack and stays readable. No layout depends on the web font loading.
Preloading is limited to the fonts the global styles use, so an unused
registry font costs no bytes.
