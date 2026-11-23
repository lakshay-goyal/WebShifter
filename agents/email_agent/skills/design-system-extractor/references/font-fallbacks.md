# Font fallbacks

Read this whenever you choose a font stack for `font.heading` or `font.body` in `email.tokens.json`.

Evidence labels are the PRD's: [V] verified on 2026-11-11, [U] unverified, [A] assumption, [R] recommendation;
source IDs resolve in `docs/PRD.md` Appendix A.

## Why a stack

- `@font-face` is unsupported in Gmail, Outlook.com and Yahoo [V][EM-8]. In those clients the brand's web font is
  never shown; the reader sees the next font in the stack that their device has.
- The rule (PRD §13.5): keep the web font as first choice only where the client supports it; append a
  metric-similar system stack and a generic family.
- The check (PRD §20.3, T-01; `tokens check` TOK-04): every font stack ends in a generic family and includes at
  least one system font before it.

## Method

PRD §13.5: classify the brand font from its name and the screenshot, select the stack for that classification from
the table, and record the reason.

1. Take the brand font: the first family in the computed `font-family` of headings (for `font.heading`) and of
   paragraphs (for `font.body`). Check `fonts` in the snapshot: status `loaded` means the site really shows it.
2. Classify it. Look at the element screenshots, not only the name: serif or sans, even or varying stroke width,
   round or narrow letterforms, slab serifs, fixed width.
3. Build the stack: brand font first, then the system fonts for that classification, then the generic family.
4. Record the classification and the reason in the token's `transform`, for example
   `"web font kept first; transitional serif system stack appended (Fraunces is a soft, high-contrast serif)"`.

If the brand font is itself a system font (Arial, Georgia, Helvetica…), it leads the stack and no web font is
involved. If the brand's heading font is a decorative display face unsuited to body text, keep it for headings
only, choose a readable body stack, and record why.

## Classification to stack

The classifications are the PRD's (§13.5): geometric sans, humanist sans, grotesque, transitional serif, slab,
monospace. The PRD calls for stacks "built from fonts present on Windows, macOS, iOS and Android" but does not list
them and did not research font availability per operating system. **The stacks below are this skill's working
defaults [A]; which fonts each device actually has is [U].** Check the result in the preview and in real clients.

| Classification | Looks like | System fonts to append, in order [A] | Generic family |
|---|---|---|---|
| Geometric sans | Round `o`, single-storey `a`, even strokes (Futura, Poppins, Montserrat, Circular) | `Century Gothic`, `Avenir Next`, `Avenir`, `Helvetica Neue`, `Arial` | `sans-serif` |
| Humanist sans | Open shapes, some stroke variation, calligraphic `a` and `g` (Open Sans, Lato, Source Sans, Gill Sans) | `Segoe UI`, `Lucida Grande`, `Verdana`, `Helvetica Neue`, `Arial` | `sans-serif` |
| Grotesque / neo-grotesque | Plain, tight, uniform (Inter, Helvetica, Roboto, Work Sans, Akzidenz) | `Helvetica Neue`, `Helvetica`, `Arial` | `sans-serif` |
| Transitional serif | Bracketed serifs, clear thick–thin contrast (Fraunces, Playfair, Libre Baskerville, Times) | `Georgia`, `Times New Roman` | `serif` |
| Slab serif | Heavy, squared serifs (Roboto Slab, Rockwell, Zilla Slab, Arvo) | `Rockwell`, `Roboto Slab`, `Georgia` | `serif` |
| Monospace | Fixed width (IBM Plex Mono, Space Mono, JetBrains Mono) | `Menlo`, `Consolas`, `Courier New` | `monospace` |

A font that fits none of these (script, blackletter, novelty display) is a display face: use it for headings only
with the nearest stack above behind it, or leave it out, and record the decision.

Examples as they appear in the token file:

```json
"heading": { "$type": "fontFamily", "$value": ["Fraunces", "Georgia", "Times New Roman", "serif"], "…": "…" },
"body":    { "$type": "fontFamily", "$value": ["Inter", "Helvetica Neue", "Helvetica", "Arial", "sans-serif"], "…": "…" }
```

## What `tokens check` accepts

- The last entry must be one of `serif`, `sans-serif`, `monospace`, `cursive`, `fantasy`.
- At least one entry before it must be a system font the toolkit knows. The list lives in `kit/lib/tokens.mjs`
  (`SYSTEM_FONTS`) and includes every font named in the table above. A font that is not on the list — the brand's
  web font, usually — may lead the stack but does not count as the system font.
- No family twice; no generic family before the end.

## Web font loading

Loading the web font itself is the template builder's concern, not this file's: web fonts are loaded only via
`@font-face` inside a media query or an MJML font block, and are never required for layout (PRD §20.3, T-02). The
stack you write must look acceptable when the web font never loads, because for many readers it will not
[V][EM-8].

## Sizes that go with the stack

PRD §20.3, T-03: body text at least 14 px, 16 px recommended; line height about 1.5. PRD §13.5: body text clamped
to 14–18 px, minimum 16 px on mobile [V][EM-19]. A fallback font can be wider or narrower than the brand font; if
the preview shows headings wrapping badly in the fallback, reduce the heading size by a step and record it.
