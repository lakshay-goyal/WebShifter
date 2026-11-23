# Extraction notes — northwind-b1

## Conflicts between supplied assets and the site
None. No design system or brand guide was supplied; all values come from the site snapshot.

## Contrast adjustments
None needed. Every required text/background pair passes at 4.5:1 or better (see `token-preview.png`, Contrast table).
One guide-level warning remains: in the dark palette the button fill `#2563eb` against the dark content surface
`#1f2937` is 2.84:1 (guide 3:1 for a button boundary). A lighter fill that passes the boundary fails the 4.5:1 text
contrast with white, so text contrast was kept. The button is clearly visible in the dark specimen.

## Defaults and low-confidence tokens
- `color.text.muted` — default `#6b7280` (the site has no muted text style in the main content).
- Dark palette surfaces, body, heading, muted, footer text and border — derived by the working method in
  `references/dark-mode.md`; no dark theme exists on the site.
- `weight.bold`, `space.*`, `border.width`, `button.letterSpacing`, `layout.contentWidth`, `layout.textAlign`,
  `layout.headerAlign`, `layout.buttonAlign`, `layout.buttonWidth` — defaults.
- `radius.image` (low) — reuses the 4 px input radius; product images on the site are placeholders.
- `layout.heroPattern` (low) — judged from the screenshot: a pale colour band, no hero image.
- `logo.darkSafe` (low) — the logo file is an opaque block with its own background.

## Open questions
- **Logo hosting.** The site serves the logo over `http://localhost` only. `logo.src` is empty and `logo.needsHosting`
  is true, so templates use the text wordmark until a public HTTPS URL is supplied.
- Font stacks follow the site's own fallbacks (Georgia for the serif, Helvetica/Arial for the sans); Fraunces and
  Inter are not embedded in email and will show only where installed.

Confirmation: defaults and low-confidence tokens were shown with the preview and accepted for this fixture
verification run by the stand-in operator.
