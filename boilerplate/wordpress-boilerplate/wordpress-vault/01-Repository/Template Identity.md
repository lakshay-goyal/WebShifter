---
title: "Template identity and Shopify inspiration"
type: "repository"
updated: "2026-11-10"
status: "guidance"
summary: "This repository is a native WordPress service-block starter; Shopify supplies the wiki pattern."
sources: []
repo_paths: ["package.json", "README.md", "agency.config.json", "docs/architecture/overview.md"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Template identity and Shopify inspiration

## Confirmed identity

The package is `agency-wordpress-blocks`. It uses Bun for composition, Composer-managed Bedrock for WordPress, PHP service modules, a native block theme, and Docker/MariaDB/Mailpit locally. The baseline selects 15 of 26 real modules. `modules/_template` is the creation scaffold.

The user's follow-up identified the sibling `../shopify` repository as the reference. Its `shopify-vault` informed this vault's numbered folders, frontmatter, Home/Task Router, source registry, immutable evidence, consistency register, CLI search/lint/repo audit, Canvas, and maintenance operations. Shopify-specific authentication, Hydrogen, GraphQL, checkout, and extension rules are not imported as WordPress behavior.

## Typebot clarification

The original prompt mentioned a current Typebot template. Searching the WordPress tree found no Typebot dependency, integration, source directory, or template. The subsequent instruction explicitly pointed to the Shopify vault for inspiration, which is the reference used here. A future actual Typebot integration needs its own source dossier and service ownership decision.

## Visual parity with the Shopify sibling

The Shopify repository is the visual reference; WordPress keeps its own native
rendering and service logic. On 2026-11-10 the canonical token contract was
aligned to the Shopify design-system agency-default instead of the previous
blue/serif palette:

| Role | Value |
|---|---|
| Canvas | `#f8f7f3` (warm page background) |
| Surface | `#ffffff` |
| Surface subtle | `#f2f0eb` |
| Text | `#17231d` |
| Muted text | `#5a665e` |
| Border / border strong | `#e2dfd8` / `#8a928c` |
| Action / hover | `#126747` / `#0b5239` |
| Success / danger | `#087443` / `#b42318` |
| Type | Inter body and display; fixed 14/16/18/22/28/40 scale |
| Radius | 4px small, 8px controls, 12px cards, pill for badges |
| Shadows | `0 1px 3px`, `0 12px 32px`, `0 18px 40px -12px` with green ink tint |

`border-strong` is now a first-class palette slug because controls need the
3:1 non-text border role. Keep `packages/design-tokens/tokens.json`,
`wordpress/themes/agency-block-theme/theme.json` and
`modules/components/assets/base.css` in lockstep; regenerate with
`bun packages/design-tokens/bin/generate.mjs`. The theme sets
`defaultFontSizes: false` and `fluid: false` so WordPress does not replace the
fixed scale with core fluid defaults. The home page now follows the Shopify storefront composition rather than the
older centred agency statement: a white header with a centred search field, one Work link and two
quiet icon actions, a full-bleed visual hero, a four-card work grid with a section action, and a
three-card service grid. Local SVG artwork lives in
`wordpress/themes/agency-block-theme/assets/`; the content, page model and
commerce behavior remain WordPress-native and intentionally differ from the
Shopify storefront. The theme version is 1.1.0 so existing installs re-scan the
pattern cache after the new patterns were added.

## What agents must preserve

Native WordPress rendering is the default. Durable behavior belongs in `modules/<id>/`, presentation in `wordpress/themes/agency-block-theme/`, canonical visual values in `packages/design-tokens/`. Client compositions select services; code existing in the catalogue does not mean it runs. Generated mu-plugins, Composer output, and runtime content are downstream artifacts.

Consult [[02-Architecture/Runtime and Hooks]] before registering behavior and [[01-Repository/Composition and Settings]] before adding configuration. Do not use assumptions from a headless Shopify starter to replace this architecture.

## Repository evidence

- [package.json](<../../package.json>)
- [README.md](<../../README.md>)
- [agency.config.json](<../../agency.config.json>)
- [docs/architecture/overview.md](<../../docs/architecture/overview.md>)
