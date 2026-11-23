# Accessibility Baseline block

This block owns a small, theme-agnostic accessibility layer: a skip link, a
consistent focus ring, reduced-motion handling, touch-target sizing, a language
attribute fallback and optional external-link markers. It requires `core` for
settings.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `skip_link` | boolean | `true` | Render and style a skip-to-content link at `wp_body_open` |
| `focus_styles` | boolean | `true` | Add a `:focus-visible` outline |
| `reduced_motion` | boolean | `true` | Shrink animations/transitions under `prefers-reduced-motion` |
| `min_touch_target` | boolean | `true` | Apply 44px targets to controls on coarse-pointer devices |
| `fix_language_attributes` | boolean | `true` | Add a `lang` attribute when the theme omits one |
| `external_link_indicator` | boolean | `false` | Mark cross-origin links with an icon and screen-reader label |

## Presets

- **default** — all baseline features on except the external-link indicator.

## Operational notes

- The skip link is printed on `wp_body_open`, which themes must call. The target
  defaults to `#content`; filter it with `agency_accessibility_skip_target` if
  the theme uses a different main-content ID. The link becomes visible on
  keyboard focus.
- Inline CSS is printed in `wp_head` only on the front end. It defines the
  standard `.screen-reader-text` utility (including its focus state) so the
  skip link and external-link labels work even when the theme lacks the class.
- `fix_language_attributes` filters `language_attributes()` and appends
  `lang="<site language>"` only when no `lang` attribute is present. It never
  overwrites a theme-provided language.
- `min_touch_target` is scoped to `@media (pointer: coarse)` and to controls
  and menu links, not to inline paragraph links. This avoids the worst layout
  regressions while meeting the 44px target for primary interactions.
- `external_link_indicator` prints a small inline script in `wp_footer`. It adds
  `.agency-external-link` to http(s) links whose hostname differs from the
  current host, appends an `aria-hidden` arrow and a `.screen-reader-text`
  "(external link)" label. It does not change `target` or `rel`.
- All output is front-end only; wp-admin and the block editor are untouched.
- The CSS is intentionally lightweight. Themes remain responsible for colour,
  spacing and component-level focus treatments; this block only supplies a
  safe baseline.
