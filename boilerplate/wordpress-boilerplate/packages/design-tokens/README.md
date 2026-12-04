# @agency/design-tokens

Dependency-free semantic design tokens for the agency WordPress boilerplate.
`tokens.json` is the single source of truth for colour, spacing, radius, fonts,
type scale, shadows, transitions and container widths. The generator turns it
into CSS custom properties, a WordPress `theme.json` fragment, React and React
Native modules, and a JSON schema.

The package uses only `node:fs`, `node:path` and `node:url`, so it runs under
both Bun and Node 22+.

## Layout

```text
packages/design-tokens/
├── package.json
├── tokens.json                 # canonical semantic tokens
├── clients/
│   └── example-brand.json      # partial per-client override
├── bin/
│   ├── generate.mjs            # --out, --tokens, --client
│   └── apply-theme.mjs         # opt-in theme.json merge
├── src/
│   └── index.ts                # types + flattenTokens() helper
├── generated/
│   ├── css-vars.css
│   ├── theme-json.tokens.json
│   ├── react.ts
│   ├── native.ts
│   └── tokens.schema.json
└── README.md
```

`generated/` is checked in so the repository works without running the
generator. Never edit generated files by hand.

## Commands

```bash
# Regenerate the canonical outputs.
bun packages/design-tokens/bin/generate.mjs

# Node works too.
node packages/design-tokens/bin/generate.mjs

# Regenerate with a client override, without touching canonical outputs.
bun packages/design-tokens/bin/generate.mjs \
  --client packages/design-tokens/clients/example-brand.json \
  --out packages/design-tokens/generated/example-brand

# A bare filename is resolved against clients/.
bun packages/design-tokens/bin/generate.mjs \
  --client example-brand \
  --out packages/design-tokens/generated/example-brand

# From inside the package.
bun run generate
```

### Client override command

The exact command for a client fork with its own override file is:

```bash
bun packages/design-tokens/bin/generate.mjs \
  --client packages/design-tokens/clients/example-brand.json \
  --out packages/design-tokens/generated/example-brand
```

Omit `--out` to overwrite the canonical `generated/` directory in that client
fork. The generator also accepts a path relative to the current directory or an
absolute path.

### Applying to the theme (opt-in)

```bash
# Preview only.
bun packages/design-tokens/bin/apply-theme.mjs --dry-run

# Merge generated settings into the active theme.json.
bun packages/design-tokens/bin/apply-theme.mjs
```

Defaults:

- `--theme wordpress/themes/agency-block-theme/theme.json`
- `--tokens packages/design-tokens/generated/theme-json.tokens.json`

`apply-theme.mjs` deep-merges only the fragment's `settings` object into
`theme.settings`. Arrays (`palette`, `fontSizes`, `fontFamilies`,
`spacingSizes`, `shadow.presets`) are replaced, so generated presets stay
authoritative. Every other theme.json key (`styles`, `customTemplates`,
`templateParts`, other settings) is preserved. Output is pretty-printed JSON.

The generator never edits the theme. Running `apply-theme.mjs` is a deliberate
operator action; the repository default theme is not modified by tests or by
`generate`.

## Merge semantics

When `--client` is passed, the client file is deep-merged over `tokens.json`:

- Plain objects merge recursively.
- Arrays replace the base array.
- Any other value replaces the base value.
- Missing keys inherit the canonical value.

Client files are intentionally partial. See `clients/example-brand.json`, which
changes only the brand name, four colours and the display font.

## Outputs

| File | Purpose |
| --- | --- |
| `generated/css-vars.css` | `:root` custom properties plus short semantic aliases. |
| `generated/theme-json.tokens.json` | `settings.color`, `typography`, `spacing`, `shadow` and `custom` for WordPress. |
| `generated/react.ts` | `tokens` object (`as const`), `Tokens` type, `cssVars`, `cssVar()`. |
| `generated/native.ts` | React Native-friendly numeric values and fluid metadata. |
| `generated/tokens.schema.json` | JSON Schema for canonical `tokens.json`. |

### CSS naming

Canonical names are kebab-case with the `agency` prefix (override with
`brand.cssPrefix`):

```css
--agency-color-primary
--agency-color-primary-hover
--agency-space-40
--agency-radius-md
--agency-font-body
--agency-text-large
--agency-shadow-md
--agency-transition-base
--agency-container-wide
```

Short aliases are also emitted, without replacing the WordPress preset slugs:

```css
--agency-space-md: var(--agency-space-40);
--agency-text-lg: var(--agency-text-large);
```

Canonical WordPress slugs remain `10`–`80` for spacing and
`small`/`medium`/`large`/`x-large`/`xx-large`/`xxx-large` for font sizes.
`xx-large` and `xxx-large` carry `clamp()` values and intentionally omit the
theme.json `fluid` object, matching the theme; their min/max values are still
available to native/consumer output.

### React

```ts
import { tokens, cssVars, cssVar } from "@agency/design-tokens/generated/react";

tokens.color.primary;       // "#126747"
tokens.space["40"];         // "1rem"
tokens.text.xLarge;         // "1.75rem"

cssVars.colorPrimary;       // "--agency-color-primary"
cssVar("spaceMd");          // "var(--agency-space-md)"
```

### React Native

React Native has no `rem` unit. `native.ts` converts rem values at a 16px base
(`0.875rem` → `14`), converts `px` values to numbers, and resolves `clamp()`
sizes to their maximum/desktop value. `textFluid` keeps numeric min/max pairs
for responsive sizing. Colours, font stacks, transitions and shadows remain
strings; shadow strings need mapping to RN shadow props.

## Validation

The generator fails loudly when the generated preset slugs drift from the theme
contract:

- colours: `base`, `contrast`, `primary`, `primary-hover`, `secondary`,
  `tertiary`, `muted`, `surface`, `border`, `border-strong`, `success`, `danger`
- font sizes: `small`, `medium`, `large`, `x-large`, `xx-large`, `xxx-large`
- font families: `body`, `display`, `mono`, then one family per font in the
  theme's `assets/fonts/fonts.json` (slug = font id). The generator reads that
  registry, so every self-hosted font can be picked in the Site Editor. A face
  that `body`, `display` or `mono` already declares is not repeated.
- spacing: `10`, `20`, `30`, `40`, `50`, `60`, `70`, `80`
- shadows: `sm`, `md`, `lg`

Change `tokens.json` and
`wordpress/themes/agency-block-theme/theme.json` together, then regenerate.

## Type helper

`src/index.ts` is type-only at import time and exposes the token interfaces,
`tokenValue()`, `toKebabCase()` and `flattenTokens(tokens)` for consumers that
need canonical CSS variable names without importing generated code.
