---
title: "Media Pipeline service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Controls image quality, large-image scaling, generated sizes, custom image sizes, alt-text advisories and opt-in WebP output."
sources: ["responsive-images"]
repo_paths: ["modules/media/module.json", "modules/media/README.md", "modules/media/media.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Media Pipeline service

## Responsibility and activation

Controls image quality, large-image scaling, generated sizes, custom image sizes, alt-text advisories and opt-in WebP output.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show media` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Turn the media pipeline on or off without removing it from the composition. |
| `jpeg_quality` | integer | `82` | minimum=40; maximum=100 | Quality used when WordPress writes JPEG images. Higher values produce larger files. |
| `big_image_threshold` | integer | `2560` | minimum=0 | Pixel dimension above which WordPress scales an uploaded image. Set to 0 to keep the WordPress default. |
| `disable_scaling` | boolean | `false` |  | Disable WordPress's automatic scaling of very large uploads. Overrides the threshold when enabled. |
| `enforce_alt_text` | boolean | `false` |  | Show an admin notice when a post's featured image is missing alternative text. This is advisory and never blocks saving. |
| `image_sizes` | array | `[]` |  | Additional image sizes to register, as objects with name, width, height and crop. |
| `disable_generated_sizes` | boolean | `false` |  | Stop WordPress from creating intermediate image sizes. Enable only when the theme and editors use original or custom sizes. |
| `convert_webp` | boolean | `false` |  | Ask the image editor to write WebP versions where supported. Requires GD or Imagick with WebP support. |

## Presets

- `default`: Default; overrides `{}`.
- `optimized`: Optimized; overrides `{"jpeg_quality": 80, "big_image_threshold": 2048, "convert_webp": true, "disable_generated_sizes": true}`.

## Cross-service consequences

Coordinate generated formats/sizes with image processing backend, theme layout, storage, SEO, headless media, and CDN variants. See [[03-Theme/Media and Responsive Images]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Upload sample formats/dimensions, inspect generated variants/quality/alt notice, render responsive sizes, and plan old-media regeneration. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This block owns the image generation policy: JPEG quality, large-image scaling,
custom image sizes, intermediate-size generation, featured-image alt-text
advisories and opt-in WebP output. It requires `core` for settings and logging.

## Operational notes

- Quality is applied through both `jpeg_quality` and
  `wp_editor_set_quality`, so JPEG and WebP output use the configured value.
  PNG output is unaffected.
- `big_image_threshold` follows WordPress semantics: a value of `0` sends
  `__return_false` to `big_image_size_threshold`, which disables scaling.
  `disable_scaling` has the same effect and takes precedence.
- Custom sizes are registered on `after_setup_theme` at priority 20. Invalid
  entries (empty name, zero width or height) are skipped. Names are sanitised
  with `sanitize_key()`.
- `enforce_alt_text` is advisory only. It prints an admin notice on post edit
  screens when a featured image exists and has an empty
  `_wp_attachment_image_alt` value. It never blocks saving or publishing.
- `disable_generated_sizes` returns an empty array from
  `intermediate_image_sizes_advanced`, which stops all intermediate sizes.
  Existing attachments keep their old files; regenerate thumbnails only after
  confirming the theme does not depend on those sizes.
- `convert_webp` uses the `image_editor_output_format` filter. It is skipped
  when `wp_image_editor_supports( ['mime_type' => 'image/webp'] )` is false.
  WebP output requires GD or Imagick compiled with WebP support. The conversion
  applies to newly uploaded/generated images, not to the existing library.
- The block does not regenerate thumbnails, delete files, or alter uploads on
  its own.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_filter` | `jpeg_quality` | 25 |
| `add_filter` | `wp_editor_set_quality` | 26 |
| `add_filter` | `big_image_size_threshold` | 30 |
| `add_filter` | `big_image_size_threshold` | 32 |
| `add_action` | `after_setup_theme` | 35 |
| `add_filter` | `intermediate_image_sizes_advanced` | 38 |
| `add_action` | `admin_notices` | 42 |
| `add_filter` | `image_editor_output_format` | 46 |

## Official sources

- [responsive-images](https://developer.wordpress.org/reference/functions/wp_get_attachment_image/) · [[90-Sources/responsive-images]]

## Repository evidence

- [modules/media/module.json](<../../modules/media/module.json>)
- [modules/media/README.md](<../../modules/media/README.md>)
- [modules/media/media.php](<../../modules/media/media.php>)
