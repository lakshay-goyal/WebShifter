# Component contract

Every folder in `components/<id>/` is one component. It contains exactly:

```text
components/<id>/
├── component.json   # public contract: props, slots, metadata, CSS variables
├── render.php       # server-side render template
└── style.css        # scoped, plain CSS using --agency-ui-* variables
```

`components/button/` is the reference implementation. Read it before starting.

## Why this shape

- **PHP is the source of truth.** The same renderer powers `agency_component()`,
  every dynamic Gutenberg block and server-side editor previews.
- **One block per component is generated from the manifest.** There is no
  per-component JavaScript file and no build step. `assets/editor.js` turns the
  manifest into inspector controls.
- **Props are public API.** They become block attributes and PHP array keys.
  Never rename a shipped prop without treating it as a breaking change.
- **CSS variables are the tuning layer.** A client can change a token, a preset
  or one component without editing the package.

## Manifest

```json
{
  "id": "button",
  "title": "Button",
  "category": "actions",
  "description": "Trigger one clearly named action.",
  "icon": "button",
  "keywords": ["cta", "action"],
  "props": [],
  "slots": {},
  "customization": [],
  "examples": [{}]
}
```

- `id` must be kebab-case and match the directory.
- `category` is one of `actions`, `forms`, `navigation`, `feedback`, `content`,
  `commerce`, `sections`, `overlays`.
- `icon` is a Dashicon slug. `description` is shown in the block inserter.
- `props` is an array. `slots` may be an object keyed by slot name or an array.
- Every prop and slot needs `type` and `default`. `name` is required for array
  entries and implicit for object keys.

### Prop entry

```json
{
  "name": "variant",
  "label": "Variant",
  "type": "string",
  "default": "primary",
  "values": ["primary", "secondary", "outline"],
  "description": "Visual role; maps to data-variant.",
  "control": "select",
  "min": 0,
  "max": 10,
  "step": 1
}
```

Rules:

- `type` is `string`, `boolean`, `integer`, `number`, `array` or `object`.
- `values` is a closed enum. The default must be one of the values.
- `min` / `max` / `step` apply to numbers.
- `control` tells the editor which control to use: `select`, `icon`, `url`,
  `textarea`. It is only a hint; the type is authoritative.
- Every prop must affect output. The check script warns when a prop never
  appears in `render.php` or as a `data-<prop>` selector in `style.css`.
- Prefer 5–15 meaningful props over one. The design-system reference props are
  the floor, not the ceiling. Add `tone`, `shadow`, `radius`, `align`,
  `imageRatio`, `density`-style props only when the template and CSS read them.

### Slot entry

```json
{
  "label": "Label",
  "type": "string",
  "default": "Add to cart",
  "control": "text",
  "format": "text"
}
```

- Slots are content, not appearance.
- `format` controls escaping in the `$text()` helper:
  - `text` → `esc_html()` (default)
  - `html` → `wp_kses_post()` for safe rich text
  - `form` → a narrow `wp_kses` allow-list for input/select/textarea markup
  - `url` → `esc_url()`
  - `attr` → `esc_attr()`
- Arrays are edited as JSON in the inspector and must be treated as untrusted.
- Keep a non-empty default for the primary slot so inserter previews look real.

## Render template

The renderer provides these variables:

| Variable | Meaning |
| --- | --- |
| `$args` | Normalised props and slots merged with defaults, plus reserved keys |
| `$props` | Only normalised props |
| `$slots` | Only normalised slots |
| `$manifest` | The full manifest |
| `$wrapper_attributes` | Complete attribute string for the root element |
| `$icon( name, args )` | Trusted SVG icon from the shared set |
| `$text( name, default )` | Escape a slot/prop according to its `format` |
| `$attr( name, default )` | Escape a value for an HTML attribute |
| `$has( name )` | True when a value is not blank |
| `$component( name, args )` | Render a nested component |

Reference pattern:

```php
<?php
if (!defined('ABSPATH')) { exit; }
$label = $text('label');
$url = (string) ($args['url'] ?? '');
?>
<a <?php echo $wrapper_attributes; ?> href="<?php echo esc_url($url); ?>">
    <span class="agency-ui-button__label"><?php echo $label; ?></span>
</a>
```

- **Always** print `$wrapper_attributes` on the single root element. It carries
  the component class, Gutenberg alignment/spacing classes, `data-*` props,
  custom CSS variables and extra attributes.
- **Never** hand-write `class="agency-ui-..."` on the root; it is already there.
- The root class is `agency-ui agency-ui-<id>`.
- Every prop is also emitted as `data-<kebab-prop>="value"` when non-empty.
  Booleans emit only when true. Use those selectors in CSS.
- `$args['variables']` is an array of CSS custom properties. `$args['attrs']`
  is an array of extra HTML attributes. Document both in `customization` when
  a component exposes a notable variable.
- Nested components must use `$component()`, not raw HTML duplication.
- Keep markup semantic and accessible: one heading level, real button/link
  elements, labels tied to inputs, `aria-*` where state demands it.
- Generate ids with `wp_unique_id()` when a component creates a label/control or
  tabs/panel relationship. Do not ship a static id default: two instances on one
  page would duplicate it and break `for`, `aria-controls` and `aria-describedby`.
- All output must be escaped. Use `esc_html`, `esc_attr`, `esc_url`,
  `wp_kses_post` or the helpers. Never echo raw request data.
- No `error_log()`, no scripts, no remote calls, no database writes.

## CSS

Plain CSS only. The reference design-system files use Tailwind `@apply`; port the
intent, not the syntax.

Rules:

1. Prefix every class with `agency-ui-<id>`; BEM element names are
   `.agency-ui-<id>__<part>`.
2. Every tunable value reads a variable with a fallback:
   `padding: var(--agency-ui-card-padding, var(--agency-ui-card-padding-default));`
3. Component-specific variables are `--agency-ui-<id>-<property>`.
4. Shared semantic values come from `assets/base.css`:
   - `--agency-ui-color-{canvas,surface,surface-subtle,text,text-muted,border,border-strong,action,action-hover,on-action,accent-subtle,danger,danger-subtle,success,success-subtle,warning,warning-subtle,info,info-subtle,sale,sale-subtle,rating,rating-subtle,overlay}`
   - `--agency-ui-font-{body,display,mono}`
   - `--agency-ui-text-{xs,sm,md,lg,xl,2xl,3xl}`
   - `--agency-ui-weight-{normal,medium,strong,bold}`
   - `--agency-ui-leading-{body,heading,control}`
   - `--agency-ui-space-{1,2,3,4,5,6,8,10,12,16,24}`
   - `--agency-ui-radius-{none,sm,md,lg,pill,control,card}`
   - `--agency-ui-border-{thin,strong}`
   - `--agency-ui-focus-{width,offset,color}`
   - `--agency-ui-duration-{fast,base}`, `--agency-ui-ease`
   - `--agency-ui-shadow-{sm,md,lg}`
   - `--agency-ui-control-height{-xs,-sm,-lg,-xl}`, `--agency-ui-control-padding-{x,y}`
   - `--agency-ui-gap`, `--agency-ui-card-padding`, `--agency-ui-row-padding-{x,y}`
5. Support the documented design-system props with `[data-<prop>="<value>"]`.
   Example: `.agency-ui-card[data-variant="raised"]`.
6. Focus: `:focus-visible` outline using the focus tokens. Never remove focus
   without a replacement.
7. Motion: transitions use the duration/ease tokens. Include a
   `prefers-reduced-motion` block when animation is meaningful.
8. Responsive: logical properties (`inline-size`, `block-size`, `padding-inline`)
   and `min-inline-size: 0` on flex/grid children. Test at 320px.
9. Touch targets: interactive controls should be at least 44px at `md` size.
10. No `!important` except the visually-hidden accessibility utility.
11. No imports, no `url()` to remote assets, no CSS nesting.

## Naming quick reference

| Design system | Package |
| --- | --- |
| `.ss-button` | `.agency-ui-button` |
| `.ss-button__label` | `.agency-ui-button__label` |
| `data-variant` | `data-variant` (same) |
| `--ss-button-radius` | `--agency-ui-button-radius` |
| `--ss-color-action` | `--agency-ui-color-action` |
| `--ss-space-4` | `--agency-ui-space-4` |

## Accessibility checklist

- Icon-only interactive elements have an accessible name.
- Decorative SVGs are `aria-hidden="true"`; the shared `$icon()` helper does it.
- State changes use `aria-busy`, `aria-invalid`, `aria-expanded`,
  `aria-current`, `aria-selected`, `aria-disabled` as appropriate.
- Inputs have labels; errors use `aria-describedby`.
- Dialogs/drawers include `role="dialog"`, `aria-modal`, a heading and a close
  control. They are visual fixtures; the application owns focus trapping.
- Tabs/accordions expose the right roles and state, even when the demo starts
  with an item open.
- Never rely on colour alone.

## Verification

```bash
# JSON contract + structure + dead-prop check
node bin/components.mjs check

# PHP syntax for one or all components
docker run --rm -v "$PWD":/app -w /app php:8.3-cli sh -c \
  'find modules/components -name "*.php" -print0 | xargs -0 -n1 php -l'

# Live smoke test after sync
bun run agency sync
curl -s http://localhost:8080/ | head
```

## Do not edit

- `components.php`, `src/*`, `assets/base.css`, `assets/editor.js`,
  `assets/editor.css`, `module.json`, `README.md`, `docs/COMPONENT-CATALOG.md`.
- Other components' folders.
- The theme, shared config, `bin/agency.mjs` or `wordpress/site` generated files.

If the foundation needs a change, report it instead of editing it.

## Required customization regression guard

Every manifest must document at least one consumed customization hook. The strict
checker rejects empty lists and CSS variables with no `var()` consumer. Add the
hook to actual CSS and verify a computed-value change in the browser, rather than
listing unused settings. Canonical shared intent lives in `contracts/commerce-ui.json`
(relative to the component package root), with platform-native APIs mapped explicitly.
