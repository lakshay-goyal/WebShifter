---
title: "Accessibility Baseline service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Adds a skip link, visible focus styles, reduced-motion and touch-target CSS, language attributes and optional external-link indicators."
sources: ["theme-accessibility"]
repo_paths: ["modules/accessibility/module.json", "modules/accessibility/README.md", "modules/accessibility/accessibility.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Accessibility Baseline service

## Responsibility and activation

Adds a skip link, visible focus styles, reduced-motion and touch-target CSS, language attributes and optional external-link indicators.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show accessibility` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the accessibility baseline on or off without removing it from the composition. |
| `skip_link` | boolean | `true` |  | Render a skip-to-content link at wp_body_open and style it to become visible on focus. |
| `focus_styles` | boolean | `true` |  | Add a consistent :focus-visible outline for keyboard users. |
| `reduced_motion` | boolean | `true` |  | Respect prefers-reduced-motion by shortening animations and transitions. |
| `min_touch_target` | boolean | `true` |  | Apply a 44px minimum touch target to links and buttons on coarse-pointer devices. |
| `fix_language_attributes` | boolean | `true` |  | Ensure the html element receives a lang attribute when the theme omits one. |
| `external_link_indicator` | boolean | `false` |  | Mark cross-origin links with a class and a screen-reader-only label using a small inline script. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

UI semantics remain a theme/component responsibility. Coordinate skip target, focus CSS, motion policy, and consent/forms dialogs. See [[03-Theme/Accessibility]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Keyboard-test the skip link and all controls, zoom, reduced motion, touch layout, and contrast. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns a small, theme-agnostic accessibility layer: a skip link, a
consistent focus ring, reduced-motion handling, touch-target sizing, a language
attribute fallback and optional external-link markers. It requires `core` for
settings.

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

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `wp_body_open` | 26 |
| `add_action` | `wp_head` | 29 |
| `add_filter` | `language_attributes` | 32 |
| `add_action` | `wp_footer` | 36 |

## Official sources

- [theme-accessibility](https://developer.wordpress.org/themes/functionality/accessibility/) · [[90-Sources/theme-accessibility]]

## Repository evidence

- [modules/accessibility/module.json](<../../modules/accessibility/module.json>)
- [modules/accessibility/README.md](<../../modules/accessibility/README.md>)
- [modules/accessibility/accessibility.php](<../../modules/accessibility/accessibility.php>)
