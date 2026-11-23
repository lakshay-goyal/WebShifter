---
title: "Observability and diagnostics"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Collect useful evidence without turning logs and health endpoints into data leaks."
sources: ["debugging", "site-health"]
repo_paths: ["modules/core/core.php", "modules/diagnostics/diagnostics.php", "bin/agency.mjs"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Observability and diagnostics

The public health endpoint is a boot/liveness signal. It is not proof that forms deliver email, checkout completes, jobs execute, CDN purges work, or backups restore. Use separate checks for each business path and keep sensitive diagnostics restricted.

## Repository tooling

`diagnostics` adds a capability-gated report, Tools screen, log tailing, and Site Health tests. `agency_log(channel, message, context)` emits a hook and writes debug output when WP_DEBUG is enabled. A log hook alone does not provision monitoring/alerts. Email/webhook/404 stores have their own caps and privacy implications.

Enable debug tooling deliberately in staging. Avoid public display of PHP errors, exposing debug.log, or retaining raw HTTP bodies and credentials. Query capture and verbose debug options can affect performance; disable them after collecting the needed evidence. Plugin/theme warnings can reveal version drift even when the page returns 200.

## Incident evidence

Capture timestamp/timezone, environment/release/composition, URL/method/status, sanitized correlation/event ID, expected/actual result, callback/job, dependency state, and relevant error codes. Reproduce the failure at the owning layer. A receiver's successful HMAC verification plus event ID is stronger delivery evidence than an outbound scheduling log.

Use Site Health as one signal, then inspect the actual user journey. Alert on failed critical paths, old queue backlog, backup age, and persistent origin/edge errors rather than merely checking whether PHP responds.

## Official sources

- [debugging](https://developer.wordpress.org/advanced-administration/debug/debug-wordpress/) · [[90-Sources/debugging]]
- [site-health](https://developer.wordpress.org/reference/hooks/site_status_tests/) · [[90-Sources/site-health]]

## Repository evidence

- [modules/core/core.php](<../../modules/core/core.php>)
- [modules/diagnostics/diagnostics.php](<../../modules/diagnostics/diagnostics.php>)
- [bin/agency.mjs](<../../bin/agency.mjs>)
