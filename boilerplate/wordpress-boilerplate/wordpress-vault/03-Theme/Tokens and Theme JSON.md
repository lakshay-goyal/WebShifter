---
title: "Tokens, theme.json, and style ownership"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Keep semantic slugs stable while applying generated settings and testing editor overrides."
sources: ["global-settings", "theme-json-settings", "theme-json-styles", "theme-json-variations"]
repo_paths: ["packages/design-tokens/bin/generate.mjs", "packages/design-tokens/bin/apply-theme.mjs", "wordpress/themes/agency-block-theme/theme.json"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# Tokens, theme.json, and style ownership

`theme.json` version 3 centralizes editor design controls and style defaults. Its `settings` describe available tools/presets; `styles` sets defaults for elements and blocks. Style variations offer alternative configurations; they do not automatically establish a second business theme.

## Local token workflow

```sh
bun packages/design-tokens/bin/generate.mjs   --client packages/design-tokens/clients/example-brand.json   --out packages/design-tokens/generated/example-brand
bun packages/design-tokens/bin/apply-theme.mjs --dry-run
```

The second command defaults to the canonical generated fragment, not the client output above. To apply the client result, pass `--tokens packages/design-tokens/generated/example-brand/theme-json.tokens.json`, inspect the dry-run, then apply deliberately. The merge affects `settings`; arrays are replaced. Existing `styles`, template definitions, and other top-level keys remain.

## Consistency checks

Preserve preset slugs when changing values, because content can reference those slugs. Align `--wp--preset--…` values from WordPress with `--agency-…` generated variables actually loaded by the consumer. Do not assume React/Native files are used by a runtime just because they exist. Native conversion of rem/clamp/shadow strings has consumer-specific limits; inspect the package README.

User Global Styles and Site Editor records can override the shipped theme. When a token change appears ineffective, inspect the actual computed style and database overrides before increasing CSS specificity. Avoid a new `!important` patch that hides the source-of-truth problem.

The current schema URL points at `trunk`; verify property support against installed core before using new fields. Test both the editor and rendered page after token generation/application.

## Official sources

- [global-settings](https://developer.wordpress.org/themes/global-settings-and-styles/) · [[90-Sources/global-settings]]
- [theme-json-settings](https://developer.wordpress.org/themes/global-settings-and-styles/settings/) · [[90-Sources/theme-json-settings]]
- [theme-json-styles](https://developer.wordpress.org/themes/global-settings-and-styles/styles/) · [[90-Sources/theme-json-styles]]
- [theme-json-variations](https://developer.wordpress.org/themes/global-settings-and-styles/style-variations/) · [[90-Sources/theme-json-variations]]

## Repository evidence

- [packages/design-tokens/bin/generate.mjs](<../../packages/design-tokens/bin/generate.mjs>)
- [packages/design-tokens/bin/apply-theme.mjs](<../../packages/design-tokens/bin/apply-theme.mjs>)
- [wordpress/themes/agency-block-theme/theme.json](<../../wordpress/themes/agency-block-theme/theme.json>)
