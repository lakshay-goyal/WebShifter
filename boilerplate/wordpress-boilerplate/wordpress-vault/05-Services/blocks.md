---
title: "Agency Gutenberg Blocks service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Three build-free dynamic Gutenberg blocks (hero, feature grid, CTA) registered from block.json with server-side rendering and shared editor conventions."
sources: ["block-metadata"]
repo_paths: ["modules/blocks/module.json", "modules/blocks/README.md", "modules/blocks/blocks.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Agency Gutenberg Blocks service

## Responsibility and activation

Three build-free dynamic Gutenberg blocks (hero, feature grid, CTA) registered from block.json with server-side rendering and shared editor conventions.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show blocks` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Register the agency/hero, agency/feature-grid and agency/cta blocks. |
| `category` | string | `"agency"` |  | Slug of the editor category used by all three blocks. The category is registered automatically. |
| `load_styles` | boolean | `true` |  | Register each block's style.css for the front end and editor. Disable when the theme owns all block styling. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Provides editor content types, while theme patterns are presentation recipes. Disabling this service affects stored agency blocks. See [[04-Blocks/Block Architecture]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Insert/edit/save/reopen all three blocks, inspect frontend output, unsafe attributes, supports, responsive layout, and missing-service fallback. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

Three dynamic blocks registered from `block.json` with **no build step**. Each
block lives in `blocks/<name>/` and contains `block.json`, `render.php`,
`index.js`, `index.asset.php` and `style.css`. Editor scripts use only the
`wp.*` globals; there is no JSX, no bundler and no npm dependency.

Requires WordPress 6.3+ (block API version 3, `render` file support).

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

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `init` | 34 |
| `add_action` | `init` | 35 |
| `add_filter` | `block_categories_all` | 36 |

## Official sources

- [block-metadata](https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/) · [[90-Sources/block-metadata]]

## Repository evidence

- [modules/blocks/module.json](<../../modules/blocks/module.json>)
- [modules/blocks/README.md](<../../modules/blocks/README.md>)
- [modules/blocks/blocks.php](<../../modules/blocks/blocks.php>)
