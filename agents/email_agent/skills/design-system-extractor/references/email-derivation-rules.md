# Email derivation rules

Read this before step 4. It holds the rule for turning each kind of website value into an email token (PRD §13.5),
worked examples, the contrast pairs to record, and the meaning of each `tokens check` finding.

Evidence labels are the PRD's: [V] verified on 2026-11-11, [U] unverified, [A] assumption, [R] recommendation;
source IDs resolve in `docs/PRD.md` Appendix A.

## Rules

`email.tokens.json` is a separate file from `brand.tokens.json`. Each token records `derived_from` and `transform`.

| Web value | Email token rule | Reason |
|---|---|---|
| Any colour (`oklch`, `color-mix`, variables, alpha) | Convert to opaque sRGB hex; alpha is flattened against its background | CSS variables and modern colour functions are unsupported in Gmail and Outlook [V][EM-8] |
| `rem`, `em`, `clamp()`, `vw` | Resolve to px at the desktop snapshot; clamp body text to 14–18 px, minimum 16 px on mobile | `rem` fails in Outlook on Windows and Yahoo [V][EM-8]; size guidance [V][EM-19] |
| Web font | Keep as first choice only where the client supports it; append a metric-similar system stack and a generic family | `@font-face` unsupported in Gmail, Outlook.com, Yahoo [V][EM-8] |
| Line height | Unitless ratio converted to px for Outlook | Word engine handling [U] |
| Border radius | Keep; cap at 24 px; mark as "square in Outlook on Windows" unless a VML button is used | `border-radius` unsupported in the Word engine [V][EM-8] |
| Box shadow, gradients, backdrop effects | Drop; substitute a border or solid fill | Unsupported in Outlook; gradients unsupported in Outlook and Yahoo [V][EM-8] |
| Spacing scale | Snap to a 4 px grid; map to MJML padding values | Predictable table layout |
| Page width | Content width 600 px | Common guidance [U] |
| Button | Table-cell "bulletproof" button with fill, text colour, padding, radius | Works without background images |
| Logo | Raster PNG at 2× display size, explicit width, transparent background only if it survives dark inversion; otherwise a padded light-background variant | SVG is rasterised or unsupported in major clients [V][EM-8] |
| Dark mode | A derived dark palette for clients that honour `prefers-color-scheme`; all colour pairs also checked for legibility under forced inversion | Three client behaviours [V][EM-15] |

**Contrast.** For every text/background pair, the toolkit computes the WCAG ratio [V][DT-16]. Pairs below 4.5:1 for
body text or 3:1 for large text and interface components are adjusted by darkening or lightening the text colour in
small steps until they pass, and the adjustment is recorded with the original value (PRD §13.5).

**Defaults.** A token that cannot be extracted takes the neutral default from `assets/default-email-tokens.json`
(dark grey text on white, system sans-serif, a 4 px radius button in the nearest extracted brand colour or dark
grey), is marked `confidence: "default"`, and is listed for confirmation (PRD §13.6).

## The email token file

The set of tokens is fixed by the schema; nothing may be added or renamed. `assets/default-email-tokens.json` has
every token in place.

| Group | Tokens | Value |
|---|---|---|
| `color.surface` | `page`, `content`, `footer` | hex |
| `color.text` | `body`, `heading`, `muted`, `footer`, `link` | hex |
| `color.action.primary` | `fill`, `text` | hex |
| `color.action.secondary` | `text`, `border` | hex |
| `color.accent`, `color.border` | `default` | hex |
| `color.dark` | `surface.{page,content,footer}`, `text.{body,heading,muted,footer,link}`, `action.primary.{fill,text}`, `border.default` | hex |
| `font` | `heading`, `body` | list of family names, generic family last |
| `size` | `h1`, `h2`, `h3`, `body`, `small` | px |
| `weight` | `heading`, `body`, `bold`, `button` | 100–900 |
| `lineHeight` | `heading`, `body` | px |
| `radius` | `button`, `card`, `image` | px |
| `space` | `xs`, `sm`, `md`, `lg`, `xl` | px, multiples of 4 |
| `border` | `width` | px |
| `button` | `paddingY`, `paddingX`, `letterSpacing` (px); `textTransform` (`none` or `uppercase`) | |
| `logo` | `src` (HTTPS URL or `""`), `file` (store-relative path or `""`), `width`, `height` (px), `alt`, `needsHosting`, `darkSafe` | |
| `layout` | `contentWidth` (px); `textAlign`, `headerAlign`, `buttonAlign` (`left` or `center`); `buttonWidth` (`auto` or `full`); `heroPattern` (`none`, `image`, `color_band`) | |

Each token:

```json
"link": {
  "$type": "color",
  "$value": "#1e3a8a",
  "$extensions": { "dev.emailkit": {
    "derived_from": "color.action.primary",
    "transform": "rgb → hex; reused for links",
    "confidence": "high",
    "contrast": { "against": "color.surface.content", "ratio": 10.35, "required": 4.5 }
  } }
}
```

- `derived_from` — dot path of a token that exists in `brand.tokens.json`, or `null` for a default.
- `transform` — what was done, in a few words, including any ratio or original value.
- `confidence` — carried from the brand token; `default` when `derived_from` is `null`.
- `original` — the value before a contrast adjustment or a cap.
- `contrast` — on text tokens only: see "Contrast pairs".

Only `layout` is read directly by the template builder; every other token reaches templates through the generated
theme.

## Worked examples

All values below are toolkit output. Run the commands; do not copy these numbers into another store.

**1. Dawn RGB triplet → hex.** Custom property `--color-button: 30, 58, 138`; computed button fill
`rgb(30, 58, 138)`.

    node kit/cli.mjs tokens convert "30, 58, 138"
    #1e3a8a
      brand token $value: {"colorSpace":"srgb","components":[0.118,0.227,0.541],"hex":"#1e3a8a"}

Email token `color.action.primary.fill` = `#1e3a8a`, `derived_from: "color.action.primary"`, `transform: "rgb → hex"`.

**2. `oklch()` → hex.**

    node kit/cli.mjs tokens convert "oklch(62% 0.19 255)"
    #1d84f5

`transform: "oklch(62% 0.19 255) → hex"`. A colour outside the sRGB gamut is mapped to the nearest sRGB colour and
the command says so; copy that note into `transform`.

**3. Translucent colour → flattened hex.** Footer background `rgba(31, 41, 55, 0.04)`, `backdrop-color`
`rgb(255, 255, 255)`.

    node kit/cli.mjs tokens convert "rgba(31, 41, 55, 0.04)" --on "rgb(255, 255, 255)"
    #f6f6f7
      note: alpha 0.04 flattened against #ffffff

Without `--on` the command refuses: the result depends on the background, and it does not guess one.

**4. `color-mix()`.**

    node kit/cli.mjs tokens convert "color-mix(in srgb, #1e3a8a 70%, white)"
    #6275ad

**5. `rem` → px.** Brand token `size.h1` = 2.5 rem; the 1280 px snapshot shows the `h1` computed at `40px`, so the
px value is 40. The PRD sets no cap on heading sizes. If you reduce a large heading for the 600 px column, that is
your judgment: record it, for example `size.h1` = 28 px with `transform: "rem → px (40); reduced for a 600 px column"`.
Body text: computed `16px` → `size.body` 16 px. A site with 13 px body text gets 14 px (the lower clamp), with the
original recorded.

**6. Line height.** Computed body `line-height: 24px` at `font-size: 16px` is ratio 1.5 → `lineHeight.body` 24 px,
`transform: "ratio 1.5 → px"`. If the email body size differs from the site's, multiply the ratio by the email size.

**7. Radius.** Button `border-radius: 6px` → `radius.button` 6 px, `transform: "kept; square in Outlook on Windows"`.
A pill of `999px` → 24 px, `original: "999px"`, `transform: "capped at 24 px; square in Outlook on Windows"`.

**8. Spacing.** Section padding `1.5rem` computed `24px` → `space.lg` 24 px. A computed `18px` gap snaps to 16 or
20 px; record which and why.

**9. Shadow, gradient.** A card with `box-shadow` → no shadow token; `color.border.default` gives the card its edge.
A gradient hero → `layout.heroPattern` `color_band` with one solid colour from the gradient, noted in
`extraction-notes.md`.

**10. Contrast failure and adjustment.** Muted text `#9ca3af` on white.

    node kit/cli.mjs tokens contrast "#9ca3af" "#ffffff"
    #9ca3af on #ffffff — 2.53:1
      4.5:1 body text: FAIL
      3:1 large text (24 px or more, or 19 px bold) and button boundaries: FAIL
      nearest text colour that reaches 4.5:1 — #6f7681 (darker; #6f7681 on #ffffff = 4.58:1)
      record: original #9ca3af (2.53:1) → adjusted #6f7681 (4.58:1)

    "muted": { "$type": "color", "$value": "#6f7681", "$extensions": { "dev.emailkit": {
      "derived_from": "color.text.muted", "confidence": "medium", "original": "#9ca3af",
      "transform": "darkened for contrast: #9ca3af (2.53:1) → #6f7681 (4.58:1)",
      "contrast": { "against": "color.surface.content", "ratio": 4.58, "required": 4.5 } } } }

**11. Button text on a brand fill.** White on amber `#f59e0b` is 2.14:1. First try the opposite text colour
(`tokens contrast "#111827" "#f59e0b"`). Only if that also fails, adjust the fill:

    node kit/cli.mjs tokens contrast "#ffffff" "#f59e0b" --min 4.5 --adjust background
      nearest background colour that reaches 4.5:1 — #ab6400 (darker; #ffffff on #ab6400 = 4.61:1)

Keep the original brand colour for non-text use (`color.accent.default`).

**12. Logo.** Header logo saved as `site/assets/logo-header.png`, 240 × 64 px, shown on the site at 120 × 32.
`logo.file` = that path; `logo.width` 120 px and `logo.height` 32 px (half the file: a 2× image); `logo.src` = the
logo's own HTTPS URL on the store if it has one, otherwise `""` with `logo.needsHosting: true`.

## Contrast pairs

Record a `contrast` object on each **text** token, against the background it is used on.

| Text token | `against` | Required |
|---|---|---|
| `color.text.body` | `color.surface.content` | 4.5 |
| `color.text.heading` | `color.surface.content` | 4.5 — or 3 when the smallest heading (`size.h3`) is 24 px or more, or 19 px or more at weight 700+ |
| `color.text.muted` | `color.surface.content` | 4.5 |
| `color.text.link` | `color.surface.content` | 4.5 |
| `color.text.footer` | `color.surface.footer` | 4.5 |
| `color.action.primary.text` | `color.action.primary.fill` | 4.5 — or 3 when the button text is large by the same test |
| `color.action.secondary.text` | `color.surface.content` | 4.5 (same test) |
| The five `color.dark.text.*` tokens and `color.dark.action.primary.text` | The matching `color.dark.*` background | Same |

`ratio` is the number `tokens contrast` prints. The check re-computes every ratio; a recorded value that differs,
a lower `required`, or a different `against` is a critical finding.

The check also computes, without needing a record, body and heading text on the footer surface and the button
boundary (fill against the content surface, 3:1). These are reported as warnings (TOK-07): look at them in the
preview.

## `tokens check` findings

| ID | Severity | Meaning | Usual fix |
|---|---|---|---|
| SCHEMA | critical | The file does not match the token schema (a non-hex colour, a unit other than px, a missing or extra token) | Fix the value named by the pointer |
| TOK-00 | critical | A token file does not exist yet | Write it |
| TOK-01 | critical | A value is not static: a variable, alias, function, gradient or relative unit | `tokens convert`; px from the snapshot |
| TOK-02 | critical | Body size outside 14–18 px; radius over 24 px; spacing off the 4 px grid | Clamp, cap or snap; record the original |
| TOK-03 | warning | Type scale out of order; content width not 600 px | Check the sizes |
| TOK-04 | critical | Font stack without a system font or without a generic family at the end | `references/font-fallbacks.md` |
| TOK-05 | critical | `derived_from` names a brand token that does not exist (warning: `null` on a token not marked `default`) | Add the brand token, correct the path, or use `null` with confidence `default` |
| TOK-06 | critical | A required pair is below its threshold, has no record, or its record is wrong | `tokens contrast`; record what it prints |
| TOK-07 | warning | An unrecorded pair is weak (text on the footer surface; button boundary) | Check the preview |
| TOK-08 | critical | The logo file is missing, not a PNG/JPEG/GIF, or has no display size (warnings: under 2×, wrong proportions) | Point at a saved file; `tokens rasterize` for an SVG |
| TOK-09 | info | Tokens with `default` or `low` confidence | List them in the notes; ask the operator |
| TOK-10 | critical | The generated theme does not compile (warning: `theme.mjml` is older than the tokens) | Fix the token; run `tokens theme` |
| TOK-11 | warning | An adjusted token records `original` but not the ratios in `transform` | Copy both ratios from `tokens contrast` |
| TOK-20 | warning | Brand token: `high` confidence without a corroborating signal; `default` source and confidence disagree | Add `corroborated_by` or lower the confidence |
| TOK-21 | warning | Brand colour: `hex` and `components` disagree | Copy both from `tokens convert` |
