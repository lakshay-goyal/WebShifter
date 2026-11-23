---
title: "Version matrix"
type: "repository"
updated: "2026-11-11"
status: "guidance"
summary: "Separate declared constraints, locked artifacts, runtime observations, and moving documentation."
sources: []
repo_paths: ["package.json", "wordpress/site/composer.json", "wordpress/site/composer.lock", "compose.yaml", "infrastructure/docker/wordpress/Dockerfile", "modules/woocommerce/module.json", "modules/mcp/module.json"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Version matrix

| Surface | Captured value | Meaning |
|---|---|---|
| Root package manager | `bun@1.3.14` | package.json declaration; CLI observed Bun 1.3.14 |
| Node | `>=22` | declared engine; not every deployment runtime is verified |
| PHP | `>=8.3`, Docker PHP 8.3 line | local runtime observed PHP 8.3.36 |
| WordPress | `7.1.*` declared; `7.1.4` locked and local `wp core version` | core docs can describe newer/older contracts |
| Bedrock helpers | autoloader/disallow-indexing/wp-config via Composer | exact versions below |
| Theme configuration | `theme.json` version 3 | schema URL is moving `trunk`, not a version pin |
| Agency Gutenberg blocks | `apiVersion: 3`, block version `1.0.0` | check block.json plus installed core |
| WooCommerce | module declares `wpackagist-plugin/woocommerce:^11.2` and slug dependency | Composer-locked and local WooCommerce 11.2.2 active; native Store API purchase-path check passed on 2026-11-11 |
| MCP Adapter | module declares plugin dependency | absent from tested marketing runtime; transport not verified |
| MariaDB | Docker `mariadb:10.11` | image tag, not a lock/digest guarantee |
| Mailpit | Docker `axllent/mailpit:latest` | moving local tool image |

## Locked production Composer packages

| Package | Version |
|---|---|
| `composer/installers` | `v2.3.0` |
| `graham-campbell/result-type` | `v1.2.0` |
| `oscarotero/env` | `v2.1.1` |
| `phpoption/phpoption` | `1.10.0` |
| `roots/bedrock-autoloader` | `1.1.0` |
| `roots/bedrock-disallow-indexing` | `2.1.0` |
| `roots/wordpress` | `7.1.4` |
| `roots/wordpress-core-installer` | `v4.0.0` |
| `roots/wordpress-no-content` | `7.1.4` |
| `roots/wp-config` | `1.0.0` |
| `symfony/polyfill-ctype` | `v1.37.0` |
| `symfony/polyfill-mbstring` | `v1.43.3` |
| `symfony/polyfill-php80` | `v1.43.0` |
| `vlucas/phpdotenv` | `v5.8.0` |
| `wp-theme/twentytwentyfive` | `1.5` |
| `wpackagist-plugin/woocommerce` | `11.2.2` |

## Upgrade rules

Inspect declared and locked values, installed plugin list, actual core/PHP, and relevant API availability. Keep core/Woo/block APIs/adapter/frontend contracts independently verified. An unversioned official page or `trunk` schema can change. Refresh sources and affected notes after dependency changes; run structural, boot and actual feature tests.

No dependencies were upgraded for this documentation task. See [[01-Repository/Verification Record]].

## Repository evidence

- [package.json](<../../package.json>)
- [wordpress/site/composer.json](<../../wordpress/site/composer.json>)
- [wordpress/site/composer.lock](<../../wordpress/site/composer.lock>)
- [compose.yaml](<../../compose.yaml>)
- [infrastructure/docker/wordpress/Dockerfile](<../../infrastructure/docker/wordpress/Dockerfile>)
- [modules/woocommerce/module.json](<../../modules/woocommerce/module.json>)
- [modules/mcp/module.json](<../../modules/mcp/module.json>)
