---
title: "Agency Core service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Foundation block: runtime helpers, a health endpoint and the read-only block inspector in wp-admin. Every composition includes it."
sources: ["rest-routes"]
repo_paths: ["modules/core/module.json", "modules/core/README.md", "modules/core/core.php"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Agency Core service

## Responsibility and activation

Foundation block: runtime helpers, a health endpoint and the read-only block inspector in wp-admin. Every composition includes it.

Type: `mu-plugin`; version: `1.0.0`. Baseline selection: **selected**. Runtime manifest default `enabled`: `n/a`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: none. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show core` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `brand_name` | string | `"Agency"` |  | Shown in the block inspector and used as the default mail sender name. |
| `support_email` | string | `""` |  | Optional address shown in the block inspector. |
| `health_endpoint` | boolean | `true` |  | Expose GET /wp-json/agency/v1/health with a non-sensitive liveness payload. |
| `modules_endpoint` | boolean | `false` |  | Expose the enabled block manifest at GET /wp-json/agency/v1/modules. Requires manage_options. |
| `admin_panel` | boolean | `true` |  | Add a read-only Agency Blocks screen under Tools. |

## Presets

- `default`: Default; overrides `{}`.
- `locked-down`: Locked down; overrides `{"modules_endpoint": false, "admin_panel": false}`.

## Cross-service consequences

Always-on runtime foundation; generated helpers come from the CLI. Keep public health minimal and module inspection private. See [[02-Architecture/Runtime and Hooks]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Boot synced loader, curl health, test module-inspector off/default and permitted/forbidden access when enabled. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

The only mandatory block. It provides:

- generated runtime helpers (`agency_config()`, `agency_module_enabled()`, `agency_log()`, `agency_rate_limit()`);
- `GET /wp-json/agency/v1/health`;
- an optional authenticated manifest endpoint;
- a read-only **Tools → Agency Blocks** screen.

It does not create content, register post types or change front-end output.

## Literal runtime hook registrations

Extracted from the PHP entry; constants/dynamic names and nested files need direct source inspection.

| Kind | Hook | Source line |
|---|---|---|
| `add_action` | `rest_api_init` | 28 |
| `add_action` | `admin_menu` | 29 |
| `add_action` | `init` | 30 |
| `add_action` | `agency_blocks_loaded` | 31 |

## Official sources

- [rest-routes](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/) · [[90-Sources/rest-routes]]

## Repository evidence

- [modules/core/module.json](<../../modules/core/module.json>)
- [modules/core/README.md](<../../modules/core/README.md>)
- [modules/core/core.php](<../../modules/core/core.php>)
