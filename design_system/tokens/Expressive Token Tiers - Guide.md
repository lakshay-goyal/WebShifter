# Expressive token tiers

[Token guide](Design%20Tokens%20-%20Guide.md) · [Themes](../themes/Themes%20-%20Library.md) · [Archetypes](../archetypes/Archetypes%20-%20Library.md)

Colour, spacing and radius alone produce the same template with a new paint job. These tiers carry the art-direction decisions the reference storefronts make: oversized display type, organic shapes, illustration and texture, tilt and motion personality. Sources: [primitives](primitive-design.tokens.json) and [semantics](semantic-design.tokens.json). Each theme sets the semantic roles. The agency default states every role explicitly in [its light patch](../themes/agency-default/agency-default-light.tokens.json).

| Tier | Primitives | Semantic roles (CSS) | Default → bold example |
| --- | --- | --- | --- |
| Display type | `family.display*` (grotesk, condensed, rounded, serif), `display.s…2xl` (clamp, up to 12rem), `weight.heavy/black`, `leading.display*`, `display-tracking.*` | `--ss-font-display`, `--ss-display-hero/section/feature`, `--ss-display-weight/leading/tracking/transform` | `display.l` → `display.2xl`, uppercase, black weight |
| Feature colour | palette entries per theme | `--ss-color-feature-1…4` + `--ss-color-on-feature-1…4`, `--ss-color-sticker/on-sticker`, `--ss-color-inverse/on-inverse` | soft neutrals → orange/black/sun/tomato blocks |
| Shape | `radius.xl/2xl`, `shape.divider.s…xl`, `shape.path.*` (wave, drip, zigzag, curve, slant, scallop, blob-1…3) | `--ss-radius-feature/media/sticker`, `--ss-shape-divider-height`, `--ss-shape-divider` (keyword hint) | curve → wave/scallop |
| Illustration | `illustration.stroke.*`, `illustration.style.*` | `--ss-illustration-stroke`, `--ss-illustration-style` | outline-flat → photo-cutout |
| Texture | `texture.grain.*`, `texture.frequency.*` | `--ss-texture-grain` (opacity for `.ss-grain`), `--ss-texture-frequency` | 0 → 0.05 |
| Rotation | `rotate.none/subtle/tilt/playful` (degrees) | `--ss-rotate-sticker`, `--ss-rotate-card` | −2° → −8° |
| Motion personality | `duration.slow/reveal/marquee*`, `ease.calm/bouncy/snappy`, `motion.personality.*` | `--ss-motion-personality`, `--ss-motion-ease`, `--ss-motion-ease-emphasis`, `--ss-motion-duration`, `--ss-motion-reveal-*`, `--ss-motion-marquee-duration` | calm → snappy/bouncy |

## Using them

- Display roles do not use the `h1` clamp. `.ss-display` (foundation) outranks the element rule, so a display heading can reach the theme's display size. Choose the real heading level separately. Wrapping uses `text-wrap: balance` and `overflow-wrap: break-word`, so 320px never overflows.
- Numbers in degrees and em are unitless: `rotate(calc(var(--ss-rotate-sticker) * 1deg))` and `letter-spacing: calc(var(--ss-display-tracking) * 1em)`.
- SVG path tokens are CSS strings for adapters that render inline SVG from the resolved token JSON. Paths use `viewBox="0 0 1200 120"` (dividers, fill below the edge) or `0 0 200 200` (blobs). The reference HTML inlines the same paths.
- Keywords such as `--ss-motion-personality: bouncy` are hints. Adapters may branch on them, and CSS can read them with style queries. They never replace reduced-motion handling: every animation stops under `prefers-reduced-motion: reduce`.
- Every `feature-n` / `on-feature-n`, `sticker`, `inverse` and `accent-subtle` pair is contrast-checked at 4.5:1 for every brand and mode by `tools/validate.py`.

## Build extensions

The DTCG subset gains three agency types, which `tools/build.py` encodes:

- `fluidDimension`: `{min, preferred: {value, unit: "vw"}, offset?, max}` → `clamp(min, Xvw + offset, max)`.
- `keyword`: a lowercase CSS identifier, emitted raw.
- `svgPath`: path data, validated and emitted as a CSS string.

Tenant overrides (`tools/tenant_theme.py`) still accept only colour, dimension and font roles.
