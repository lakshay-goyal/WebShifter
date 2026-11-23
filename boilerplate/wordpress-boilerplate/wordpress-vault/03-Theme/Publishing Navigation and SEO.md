---
title: "Publishing, navigation, and SEO ownership"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Preserve content workflow and one owner for metadata, canonical URLs, and navigation."
sources: ["support-publishing", "support-editor", "support-site-editor", "sitemaps", "robots"]
repo_paths: ["infrastructure/scripts/seed-content.sh", "modules/seo/seo.php", "agency.config.json"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Publishing, navigation, and SEO ownership

WordPress content has publication states and editorial permissions. Draft, pending, future, private, password-protected, and published content need deliberately different behavior across templates, feeds, APIs, search, caches, and AI reads. A preview URL is not access control, and future publication depends on a working scheduler.

## Local presentation

The seeder supplies baseline pages and navigation; inspect its idempotency before rerunning it on client content. The theme uses shared parts and block navigation. Updating a navigation record in the editor is different from modifying the source seed/template. Keep one authoritative handoff process.

The `seo` service owns basic descriptions/canonical/social metadata/JSON-LD/robots and can defer to recognized SEO plugins. Core supplies a sitemap; `enable_sitemap` toggles it rather than creating another sitemap. Keep exactly one metadata owner. Do not confuse robots/noindex with authentication or blocking private content.

## Verification

Test home/posts page, singular content, archives, pagination, search, 404, and changed slugs. Inspect rendered head tags, canonical consistency, social image URLs, sitemap inclusion, and redirect chains. Ensure drafts/private submissions/delivery logs never appear in public listings. For multilingual output, verify language-specific URLs and reciprocal hreflang rather than generating tags from a locale list alone.

The baseline `searchVisibility: false` and Bedrock nonproduction indexing policy require an explicit launch review. Confirm actual WordPress options and rendered robots behavior instead of inferring visibility from a JSON setting name.

## Official sources

- [support-publishing](https://wordpress.org/documentation/article/post-status/) · [[90-Sources/support-publishing]]
- [support-editor](https://wordpress.org/documentation/article/wordpress-block-editor/) · [[90-Sources/support-editor]]
- [support-site-editor](https://wordpress.org/documentation/article/site-editor/) · [[90-Sources/support-site-editor]]
- [sitemaps](https://developer.wordpress.org/reference/classes/wp_sitemaps/) · [[90-Sources/sitemaps]]
- [robots](https://developer.wordpress.org/reference/functions/wp_robots/) · [[90-Sources/robots]]

## Repository evidence

- [infrastructure/scripts/seed-content.sh](<../../infrastructure/scripts/seed-content.sh>)
- [modules/seo/seo.php](<../../modules/seo/seo.php>)
- [agency.config.json](<../../agency.config.json>)
