---
title: "Localization and multilingual content"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Separate translated interface strings from translated content, routing, language tags, and caches."
sources: ["i18n", "template-hierarchy"]
repo_paths: ["modules/multilingual/multilingual.php", "modules/blocks/blocks.php", "modules/seo/seo.php"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# Localization and multilingual content

Internationalization prepares UI strings for translation using text domains, context/plurals, and escaped translation helpers. Content translation is a separate editorial/modeling concern. Use locale-aware formatting for user-facing dates/numbers and avoid concatenating sentences that translators need to reorder.

## Local module scope

`multilingual` provides lightweight locale routing, language switcher, hreflang, and optional browser-language redirect. It is not a translation engine. Inspect its plugin deferral behavior and chosen integration before installing Polylang/WPML or assigning translated-object relationships. The agency blocks also have their own text domain/loading path.

## Cross-service effects

Navigation, slugs, SEO canonical/hreflang, search, cache keys, media alternatives, forms/error strings, and consent copy need language-specific treatment. A language switcher must resolve an appropriate translated destination rather than generate a plausible but nonexistent URL. Browser-language redirects should not repeatedly override a visitor's explicit choice.

Test each language's content/URL, fallback for missing translation, language attributes, RTL/long text layout where relevant, reciprocal alternate links, cache partitioning, search behavior, and no redirect loops. Interface strings in a translated theme do not establish translated posts or checkout.

Choose one owner for language routing and avoid parallel redirect/canonical logic across modules, plugins, and the CDN.

## Official sources

- [i18n](https://developer.wordpress.org/plugins/internationalization/how-to-internationalize-your-plugin/) · [[90-Sources/i18n]]
- [template-hierarchy](https://developer.wordpress.org/themes/templates/template-hierarchy/) · [[90-Sources/template-hierarchy]]

## Repository evidence

- [modules/multilingual/multilingual.php](<../../modules/multilingual/multilingual.php>)
- [modules/blocks/blocks.php](<../../modules/blocks/blocks.php>)
- [modules/seo/seo.php](<../../modules/seo/seo.php>)
