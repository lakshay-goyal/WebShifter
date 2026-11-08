---
title: "Template identity and Shopify inspiration"
type: "repository"
updated: "2026-11-08"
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

## What agents must preserve

Native WordPress rendering is the default. Durable behavior belongs in `modules/<id>/`, presentation in `wordpress/themes/agency-block-theme/`, canonical visual values in `packages/design-tokens/`. Client compositions select services; code existing in the catalogue does not mean it runs. Generated mu-plugins, Composer output, and runtime content are downstream artifacts.

Consult [[02-Architecture/Runtime and Hooks]] before registering behavior and [[01-Repository/Composition and Settings]] before adding configuration. Do not use assumptions from a headless Shopify starter to replace this architecture.

## Repository evidence

- [package.json](<../../package.json>)
- [README.md](<../../README.md>)
- [agency.config.json](<../../agency.config.json>)
- [docs/architecture/overview.md](<../../docs/architecture/overview.md>)
