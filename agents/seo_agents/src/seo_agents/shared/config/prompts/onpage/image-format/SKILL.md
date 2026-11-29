---
name: image-format
description: Every image a page uses (img, srcset, picture sources, CSS backgrounds, og:image, icons) is served as WebP or AVIF, judged by the served content type, not the file name; a fix per image source. Deterministic.
kind: deterministic
order: 24
---
## What the function does (`modern_image_format_check.check_image_format`)
Check name `image_format`, requirement `webp`, category technical, runs after `media_technical`.

| Step | Rule | Output |
| --- | --- | --- |
| refs | crawler `image_refs` (img currentSrc, srcset candidates, `<picture><source>`, CSS backgrounds) + `images` + og:image / twitter:image + `link[rel~=icon]`; `data:` URIs skipped | `data.refs` |
| format | `served_format` / `served_type` (`image_responses`) first, then an explicit `format=` parameter, then the file name; SVG counts as modern | `data.refs[].format`, `format_source` |
| share | modern / known refs, per page; also without third-party images | `data.share`, `data.share_first_party` |
| repo asset | the URL resolves to a raster under `public/`, `app/`, `src/`, `apps/*/…`, `packages/*/src/`, the WP theme or `modules/` | change `images.format` (`convert_asset`, asset `{src, dest, format: webp}`, original kept) + one `images.format.reference` (`replace_snippet`) per `grep -rn <basename>` hit, depending on the conversion |
| Shopify CDN | host `cdn.shopify.com` / `mock.shop` / `*.myshopify.com` files / `/cdn/shop/` | ONE site-scoped change `images.format.cdn` to `shopifyImageUrl()` (explicit `format=webp`); seo-fix applies it only after the HEAD guard (no Accept header must return image/webp), else falls back to `preferredContentType: WEBP` in the GraphQL fragments |
| WP uploads | path has `/app/uploads/` or `/wp-content/uploads/` | `images.format.wp_config` (`media.convert_webp: true` in agency.config.json, then `bun bin/agency.mjs sync`), `images.format.wp_filter_hook` + `images.format.wp_filter` (WebP sub-size filter in `modules/media/media.php`, never the synced mu-plugins copy), admin_migration `images.format.wp_regenerate` (`wp media regenerate --yes`) |
| third party / unresolved | anything else | advice `images.format.third_party` / `images.format.unresolved` (low) |

- Conversion is done by seo-fix with `scripts/convert_images.mjs` (sharp, `bunx sharp-cli` fallback, quality 80, writes `<name>.webp` next to the source, never deletes the original).
- MediaTechnicalCheck no longer reports format: the two checks never report the same image for format.
