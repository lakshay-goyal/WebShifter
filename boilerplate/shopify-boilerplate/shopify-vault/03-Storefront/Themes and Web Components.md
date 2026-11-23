---
title: "Themes, Liquid, Ajax, and Storefront Web Components"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Adjacent Shopify storefront options and their limited role in this Hydrogen-first template."
sources: ["themes", "theme-architecture", "theme-extensions", "liquid", "ajax-api", "web-components"]
repo_paths: ["examples/web-components/index.html"]
tags: ["shopify", "storefront"]
api_versions: []
---

# Themes, Liquid, Ajax, and Storefront Web Components

This repository is Hydrogen-first and contains **no full Liquid theme**. `examples/web-components/index.html` demonstrates an embeddable storefront surface. Treat themes and web components as alternate/adjacent integration paths, not as hidden features already present in the app.

## Theme architecture

A Shopify theme uses Liquid templates/sections/snippets, JSON templates, assets, settings, locales, and merchant editor composition. Theme app extensions add app blocks/embeds without directly mutating theme code in the old pattern. The merchant must enable/place the block/embed; deploying its code alone does not activate it.

If a client needs a theme instead of headless, create a separate client repository with the selected Shopify theme workflow. Use the theme's schema, app-block support, preview/activation, Liquid validation, accessibility, localization, and performance rules. Do not transform Hydrogen React components into Liquid by copying JSX.

## Ajax versus Storefront

The Ajax API is for interactions in a Shopify-hosted online-store context with its own session/URL behavior. It is not a generic replacement for the Storefront cart used by Hydrogen or native. Choose the API matching the storefront/runtime and preserve its identity/session semantics.

## Storefront Web Components

Web components provide composable catalog/cart/checkout UI on an existing page. Use public Storefront data, configure the intended store and published resources, and test account/market/consent/cart continuity. A static example is not a full client storefront or proof of checkout activation.

Embedded components still need clear ownership for styling, accessibility, data requests, analytics, and buyer identity. Avoid multiple independent cart systems on one page. Test host-page CSS, focus, mobile behavior, third-party scripts, and content security restrictions.

## Agent routing

For Hydrogen work, start with the current Hydrogen notes. For a theme request, ingest the actual selected theme and relevant Liquid schema before implementation. For an embed request, inspect the example and current component reference. Keep Admin writes and secrets in an authenticated backend regardless of which UI surface is chosen.

## Related notes

[[02-Architecture/Surface Selection]] · [[03-Storefront/UI and Design Consistency]] · [[05-Extensions/Extension Lifecycle]]

## Official sources

- [themes](https://shopify.dev/docs/storefronts/themes) · [[90-Sources/themes]]
- [theme-architecture](https://shopify.dev/docs/storefronts/themes/architecture) · [[90-Sources/theme-architecture]]
- [theme-extensions](https://shopify.dev/docs/apps/build/online-store/theme-app-extensions) · [[90-Sources/theme-extensions]]
- [liquid](https://shopify.dev/docs/api/liquid) · [[90-Sources/liquid]]
- [ajax-api](https://shopify.dev/docs/api/ajax) · [[90-Sources/ajax-api]]
- [web-components](https://shopify.dev/docs/api/storefront-web-components) · [[90-Sources/web-components]]

## Repository evidence

- [examples/web-components/index.html](../../examples/web-components/index.html)
