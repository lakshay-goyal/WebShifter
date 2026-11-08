---
title: "Runtime, hooks, and must-use loading"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Understand load order before attaching callbacks or relying on plugin state."
sources: ["mu-plugins", "hooks", "actions", "filters"]
repo_paths: ["bin/agency.mjs", "modules/core/core.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# Runtime, hooks, and must-use loading

WordPress composes behavior through actions (side effects at lifecycle points) and filters (transform and return a value). Priorities and accepted argument counts are part of a callback's contract. Avoid doing expensive work simply because PHP loads a file. Keep callbacks idempotent where repeated execution is possible.

## This loader

The generated loader establishes helpers, requires selected module entries, then fires `agency_blocks_loaded`. These are must-use services; ordinary activation hooks do not run. Register CPTs, shortcodes, and blocks on `init`, routes on `rest_api_init`, theme features on `after_setup_theme`, and front-end assets through enqueue hooks. Defer optional-plugin detection until normal plugins can load; loading the mu-plugin first does not mean WooCommerce classes already exist.

## Interaction failures to inspect

- Two services emitting the same header or metadata: record which filter/output callback owns the result and its priority.
- Save callbacks: skip autosaves/revisions as appropriate, avoid recursive `wp_update_post`, and deduplicate work before scheduling integrations.
- Cron callbacks: registration must exist when the job runs; disabling/removing a module needs an explicit cleanup or retirement plan.
- Cached responses may bypass PHP entirely; a callback is not proof of an edge purge or authorization.

For a bug, identify the trigger, callback, priority, arguments, guard conditions, output/storage effect, and later callbacks that might overwrite it. The [[01-Repository/Hook Inventory]] is an extracted starting point; inspect current code for dynamic hook names. Compare one selected module enabled and disabled, then exercise the real page/API/job rather than testing callback registration alone.

## Official sources

- [mu-plugins](https://developer.wordpress.org/advanced-administration/plugins/mu-plugins/) · [[90-Sources/mu-plugins]]
- [hooks](https://developer.wordpress.org/plugins/hooks/) · [[90-Sources/hooks]]
- [actions](https://developer.wordpress.org/plugins/hooks/actions/) · [[90-Sources/actions]]
- [filters](https://developer.wordpress.org/plugins/hooks/filters/) · [[90-Sources/filters]]

## Repository evidence

- [bin/agency.mjs](<../../bin/agency.mjs>)
- [modules/core/core.php](<../../modules/core/core.php>)
