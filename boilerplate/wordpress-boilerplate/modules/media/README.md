# Media Pipeline block

This block owns the image generation policy: JPEG quality, large-image scaling,
custom image sizes, intermediate-size generation, featured-image alt-text
advisories and opt-in WebP output. It requires `core` for settings and logging.

## Settings

| Setting | Type | Default | Purpose |
| --- | --- | --- | --- |
| `enabled` | boolean | `true` | Master switch |
| `jpeg_quality` | integer | `82` | JPEG/WebP quality, clamped to 40–100 |
| `big_image_threshold` | integer | `2560` | Max upload dimension before scaling; `0` disables scaling |
| `disable_scaling` | boolean | `false` | Disable big-image scaling entirely |
| `enforce_alt_text` | boolean | `false` | Show an advisory notice when a featured image has no alt text |
| `image_sizes` | array | `[]` | Custom sizes as `{name, width, height, crop}` objects |
| `disable_generated_sizes` | boolean | `false` | Stop creating all intermediate image sizes |
| `convert_webp` | boolean | `false` | Map JPEG/PNG output to WebP when the editor supports it |

## Presets

- **default** — WordPress-like behavior with a milder JPEG quality and the
  2560px scaling threshold.
- **optimized** — quality 80, 2048px threshold, WebP output enabled and
  intermediate sizes disabled. Review theme image sizes before using this
  preset; disabling intermediate sizes can leave templates without the
  thumbnail/medium/large files they expect.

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
