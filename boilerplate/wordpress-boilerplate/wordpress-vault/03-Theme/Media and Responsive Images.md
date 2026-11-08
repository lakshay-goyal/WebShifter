---
title: "Media and responsive images"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Balance visual quality, responsive delivery, editor usability, and storage cost."
sources: ["images", "responsive-images", "support-media"]
repo_paths: ["modules/media/media.php", "modules/media/module.json"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Media and responsive images

Use attachment-aware WordPress rendering when possible so generated sizes, dimensions, alt text, and responsive attributes remain available. A raw upload URL can bypass useful metadata and produce an oversized image. Image alternative text belongs to its meaning in context; the media service's advisory is not an automatic authoring solution.

## Local policy

The `media` service owns quality, large-image threshold, sizes, removal of selected intermediate sizes, alt-text notices, and optional WebP output. Inspect exact settings before changing them. Removing sizes can affect layouts and plugins that expect them. Quality and output changes generally affect newly generated images; existing attachments may need an explicit, staged regeneration/backfill with storage estimates.

## UI consequences

Keep intrinsic dimensions/aspect ratio to reduce layout movement. Choose the appropriate requested size and verify `srcset`/`sizes` against actual layout widths. Do not blindly lazy-load the largest above-the-fold image. Crop decisions must preserve the useful subject on small screens. A CSS background needs an alternative content strategy when it conveys meaning.

## Service interactions

CDN caches may retain old generated variants. Backups must include uploads, and a restore must recover metadata as well as files. SEO social images have distinct aspect/URL requirements. Headless clients need an explicit media representation rather than guessing size paths.

Check new and existing JPEG/PNG/WebP uploads, small and large source dimensions, frontend rendering, editor preview, failed processing, filesystem permissions, generated storage, and cache invalidation. Confirm the actual PHP image backend supports the desired format.

## Official sources

- [images](https://developer.wordpress.org/themes/functionality/media/images/) · [[90-Sources/images]]
- [responsive-images](https://developer.wordpress.org/reference/functions/wp_get_attachment_image/) · [[90-Sources/responsive-images]]
- [support-media](https://wordpress.org/documentation/article/media-library-screen/) · [[90-Sources/support-media]]

## Repository evidence

- [modules/media/media.php](<../../modules/media/media.php>)
- [modules/media/module.json](<../../modules/media/module.json>)
