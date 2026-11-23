# Agency Gutenberg Blocks

Three dynamic blocks registered from `block.json` with **no build step**. Each
block lives in `blocks/<name>/` and contains `block.json`, `render.php`,
`index.js`, `index.asset.php` and `style.css`. Editor scripts use only the
`wp.*` globals; there is no JSX, no bundler and no npm dependency.

Requires WordPress 6.3+ (block API version 3, `render` file support).

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Register the three blocks |
| `category` | string | `agency` | Editor category slug, registered automatically |
| `load_styles` | boolean | `true` | Register each `style.css`; `false` lets the theme own styling |

Preset: `default`.

## Blocks and attributes

### `agency/hero`

| Attribute | Type | Default | Rendered as |
| --- | --- | --- | --- |
| `eyebrow` | string | `""` | Small uppercase paragraph |
| `heading` | string | `""` | `<h2>` (sanitised HTML) |
| `body` | string | `""` | Rich text body |
| `primaryLabel` | string | `""` | Primary link text |
| `primaryUrl` | string | `""` | Primary link URL |
| `secondaryLabel` | string | `""` | Secondary link text |
| `secondaryUrl` | string | `""` | Secondary link URL |
| `variant` | enum `default`, `primary` | `default` | Light or dark presentation |

A button renders only when both its label and URL are non-empty. Empty eyebrow,
heading or body is omitted.

### `agency/feature-grid`

| Attribute | Type | Default | Rendered as |
| --- | --- | --- | --- |
| `heading` | string | `""` | Section `<h2>` |
| `intro` | string | `""` | Intro rich text |
| `items` | array | `[]` | `{title, body, icon}` objects |

Each item becomes a `<li>` card. `icon` is short text/emoji rendered with
`esc_html()` inside `aria-hidden` decoration; it is not an image or icon-font
picker. `body` is plain text with line breaks preserved (the editor uses a
textarea). Empty items are skipped. The grid uses CSS `auto-fit` and collapses
to one column on small screens.

### `agency/cta`

| Attribute | Type | Default | Rendered as |
| --- | --- | --- | --- |
| `heading` | string | `""` | Centered `<h2>` |
| `body` | string | `""` | Centered rich text |
| `buttonLabel` | string | `""` | Button text |
| `buttonUrl` | string | `""` | Button URL |

The button renders only when both label and URL are set.

All three blocks support `anchor`, wide/full alignment and spacing (padding and
margin) via `supports`. They declare `html: false`, so they cannot be converted
to raw HTML.

## Editor usage

Insert from the **Agency Blocks** category:

- Hero: edit the eyebrow, heading and body inline; use the **Hero links** panel
  for both buttons and the light/dark variant.
- Feature Grid: edit heading/intro inline, then add, edit and remove cards. Each
  card has title, body and icon text.
- CTA: edit heading/body inline; use the **Button** panel for the label and URL.

Editor labels and placeholders use the `agency-blocks` text domain. The editor
canvas shows non-clickable button previews; front-end links are real.

## Registration details

- `blocks.php` runs on `init` and calls
  `register_block_type(__DIR__ . '/blocks/<name>', $args)` only when the block
  directory and `block.json` exist. Missing files are skipped, not fatal.
- The configured `category` is passed as an argument and the category slug is
  added through `block_categories_all` if absent.
- `load_styles: false` passes `style => false` to `register_block_type()`, so the
  front-end/editor `style.css` is not registered. The theme must supply styles.
- `index.asset.php` supplies the editor dependencies (`wp-blocks`,
  `wp-element`, `wp-block-editor`, `wp-components`, `wp-i18n`) because there is no
  build-generated asset file. Keep it next to `index.js` if you edit the script.
- Attributes are declared in `block.json` (authoritative) and duplicated in
  `index.js` for the client-side registration. Update both together.
- Rendering is server-side (`render` in `block.json`, `render.php`); `save()`
  returns `null`. No block markup is stored in post content, so markup changes do
  not invalidate existing posts.

## Styling

Each block ships its own scoped CSS:

| Block | Main classes |
| --- | --- |
| Hero | `.agency-hero`, `.agency-hero--primary`, `.agency-hero__inner`, `__eyebrow`, `__heading`, `__body`, `__actions`, `.agency-button*` |
| Feature grid | `.agency-feature-grid`, `__inner`, `__heading`, `__intro`, `__items`, `__item`, `__icon`, `__title`, `__body` |
| CTA | `.agency-cta`, `__inner`, `__heading`, `__body`, `__actions`, `.agency-button*` |

Colors fall back to `var(--wp--preset--color--base|--contrast)` so block themes
can supply palette values. The hero and CTA define their own `.agency-button`
styles because each stylesheet must stand alone. Override in the theme with
higher specificity; do not edit the module CSS for client branding.

## Operational notes

- No build, no external JS/CSS dependencies, no REST routes or options.
- `render.php` escapes all output and sanitises URLs with `esc_url()`.
- The editor scripts must remain valid without transpilation; avoid JSX, optional
  chaining and template literals if extending them.
- If the theme registers its own `agency` category, the block reuses it instead
  of adding a duplicate.
- Changing block names or attribute types after content exists will orphan
  stored attributes. Treat names and types as a public contract.
