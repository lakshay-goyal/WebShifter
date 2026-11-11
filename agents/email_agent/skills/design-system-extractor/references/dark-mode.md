# Dark mode

Read this when deriving the `color.dark.*` tokens and when deciding `logo.darkSafe`.

Evidence labels are the PRD's: [V] verified on 2026-11-11, [U] unverified, [A] assumption, [R] recommendation;
source IDs resolve in `docs/PRD.md` Appendix A.

## What email clients do

Dark mode behaviour falls into three groups: no change, partial inversion, and full inversion that cannot be
targeted (Gmail on iOS, Outlook on Windows) [V][EM-15]. Dark mode cannot be fully controlled (PRD §26.2).

The consequence the PRD draws: **design for inversion survival, not for a controlled dark theme** (PRD §3.5). So
there are two jobs:

1. A derived dark palette, used by clients that honour `prefers-color-scheme` (PRD §13.5). The generated theme
   applies it in a `prefers-color-scheme: dark` block and repeats it for Outlook.com's attribute selectors
   (PRD §20.5, D-01, D-02).
2. Light-palette choices that stay legible when a client inverts colours on its own.

## Deriving the dark palette

The PRD requires a derived dark palette and contrast-checked pairs; it does not prescribe how to derive the values.
The steps below are this skill's working method [A]. Every pair is checked by the toolkit whatever method you use.

| Token | Method [A] |
|---|---|
| `color.dark.surface.page` | A near-black, not pure black. If the brand's own dark colour (a dark footer or header on the site) is dark enough, use it and set `derived_from` to that brand token |
| `color.dark.surface.content` | One step lighter than the page, so the content column is still distinguishable |
| `color.dark.surface.footer` | The page colour, or between page and content |
| `color.dark.text.body`, `heading` | Off-white for body; slightly lighter for headings |
| `color.dark.text.muted`, `footer` | A mid grey that still reaches 4.5:1 on its surface |
| `color.dark.text.link` | The brand's action colour, lightened until it reaches 4.5:1 on the dark content surface |
| `color.dark.action.primary.fill` | The brand's action colour if its text still passes on it and it stands out from the dark surface; otherwise lightened |
| `color.dark.action.primary.text` | Whichever of the light or dark text colours reaches the threshold on the dark fill |
| `color.dark.border.default` | A grey between the content surface and the muted text |

Use the toolkit for every step that involves a number:

    node kit/cli.mjs tokens contrast "<text>" "<dark surface>" --min 4.5

When the pair fails, the command prints the nearest passing colour; on a dark surface it lightens the text. Record
`transform` (for example `"brand action colour lightened for dark surfaces: #1e3a8a (1.41:1) → #698ee6 (4.62:1)"`)
and the `contrast` object, exactly as for the light palette. Tokens you could not tie to a brand token keep
`derived_from: null` and `confidence: "default"`; `assets/default-email-tokens.json` has a complete neutral dark
palette to start from.

The same pairs are required in the dark palette as in the light one (`references/email-derivation-rules.md`,
"Contrast pairs"). `tokens check` re-computes each of them (TOK-06).

## Inversion survival (light palette)

These come from the PRD's template requirements; they constrain the token values you choose.

| Requirement | PRD |
|---|---|
| Every colour pair is set explicitly, text and background, so that partial inversion stays legible | §20.2, L-09 |
| No pure `#ffffff` backgrounds or pure `#000000` text where an off-white or near-black token exists | §20.5, D-03 (info) |
| Contrast holds in the emulated dark preview and under a simulated full inversion | §20.5, D-04 (warning) |

What that means here:

- Give text and its surface real, separate token values; never rely on a client default for either.
- Avoid a text colour that is only just legible on its surface: a pair near the threshold is the first to fail
  when a client shifts one of the two colours.
- A brand colour used as a thin border or small icon may vanish when inverted. That is acceptable for decoration,
  not for anything that carries meaning.

How individual clients choose which colours to invert was not researched in the PRD [U]. Treat the preview's dark
rendering as an approximation; only real clients show the actual result (PRD §26.2).

## Logo

PRD §13.5: a raster PNG at 2× display size, with a transparent background **only if it survives dark inversion**;
otherwise a padded light-background variant.

Decide `logo.darkSafe` by looking at the logo on the dark content surface in `token-preview.png` (it is shown on
both surfaces):

| What you see | `darkSafe` | What to do |
|---|---|---|
| Opaque background, or artwork clearly visible on both light and dark | `true` | Nothing |
| Transparent background with dark artwork that fades into the dark surface | `false` | Ask the operator for a light-on-dark version or a version on a padded light background. Record the question in `extraction-notes.md` |
| Transparent background with light artwork that fades into the light surface | `true` for dark, but unusable on light | Ask the operator for the standard version; do not recolour the logo yourself |

Never generate, redraw or recolour a logo. Use only a file captured from the site or supplied by the operator. If
the only logo is an SVG, rasterise it with the toolkit (the failure table in `SKILL.md`), then judge the PNG.
