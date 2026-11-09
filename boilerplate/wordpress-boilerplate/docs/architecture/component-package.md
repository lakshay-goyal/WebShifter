# Component package architecture

`modules/components` is the presentation contract for every client built with
the boilerplate. It is deliberately a **service block**, not a theme feature:
business services can depend on it, themes can restyle it, and a client can
disable it without touching PHP.

## Layers

```text
component.json ──► Registry ──► Renderer ──► render.php ──► HTML
       │                │            │
       │                │            └─ normalises props, escapes, data-*
       │                └─ defaults, block attributes, editor catalogue
       └─ props / slots / CSS variables / metadata

Registry ──► Blocks ──► register_block_type( 'agency-ui/<id>' )
                 │
                 └─ shared assets/editor.js builds inspector + SSR preview

Settings ──► tokens/presets.json ──► CSS custom properties ──► style.css
```

### Why not one `components` Gutenberg block?

One block per component gives editors a searchable inserter entry, per-block
styles and native block supports (alignment, anchor, spacing). The manifest
keeps the block definitions consistent and removes 45 hand-written `index.js`
files.

### Why not a theme?

The same component markup is needed by service blocks (forms, email, commerce,
CRM) outside the theme. The theme owns palette and typography; the package owns
structure and interaction states. A theme can replace the CSS entirely with
`load_styles: false`.

### Why server-side previews?

A single shared `editor.js` renders `ServerSideRender` for every component. This
guarantees that the editor preview uses the real PHP template, escaping and
registered styles, and it means a new component needs no JavaScript.

## State and data flow

1. A client config selects the module, a preset and optional overrides.
2. `Settings::css()` converts those values into `--agency-ui-*` custom properties
   and prints them with the base stylesheet.
3. `Registry::all()` reads every `components/*/component.json`.
4. `Blocks::register()` registers one dynamic block per manifest with attributes
   generated from props and slots.
5. `Renderer::render()` merges defaults, normalises types, validates enums,
   builds `data-*` and CSS-variable attributes, then includes `render.php`.
6. The template prints `$wrapper_attributes` and escapes content through
   `$text()`, `$attr()`, `$url()` equivalents or WordPress escaping functions.
7. `Assets` enqueues the base layer plus the used component stylesheet.

## Extension points

| Need | Do this |
| --- | --- |
| New component | Add `components/<id>/` with three files; run the check + catalogue |
| New variant | Add a prop value + a `[data-prop="value"]` CSS rule |
| New icon | Add a path to `src/Icons.php`; it appears in every icon control |
| New personality | Add a theme block to `tokens/presets.json` and the enum in `module.json` |
| Denser UI | Set `density: compact` or use `data-agency-ui-density` |
| Client colours | Set `accent_color`, `surface_color`, `text_color` or override tokens in CSS |
| Theme-owned CSS | Set `load_styles: false`; keep the PHP renderer |
| Per-section theme | Add `data-agency-ui-theme="editorial"` to a wrapper |

## Contract stability

Props and slots become block attributes and PHP array keys. Renaming them is a
breaking change for stored block content and for service blocks that call the
helper. Add a new prop instead, or keep a deprecated alias in `component.json`.

The manifest's `values` enum is enforced by both the renderer and the WordPress
block attribute schema. Unknown values fall back to the default, so a stale
client cannot inject arbitrary CSS or markup through a prop.

## Security boundaries

- Manifests and render templates are code. Treat them like PHP, not user input.
- Slot content is escaped by `$text()` according to `format`. `html` uses
  `wp_kses_post`; `url` uses `esc_url`; everything else uses `esc_html`.
- Custom CSS variables are restricted to `--token-name` and values cannot
  contain braces, semicolons, angle brackets or `expression(`.
- Extra HTML attributes reject `on*` and `srcdoc`.
- Icons are a fixed allow-list in `src/Icons.php`; components accept icon names,
  never raw SVG from the editor.
- Commerce components render data only. Mutations stay in WooCommerce CRUD/HPOS
  service blocks.
