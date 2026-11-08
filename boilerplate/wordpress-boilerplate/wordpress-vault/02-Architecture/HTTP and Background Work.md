---
title: "HTTP calls and background work"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Keep remote service latency off interactive requests and make failures observable."
sources: ["http", "safe-http", "cron", "cron-schedule", "system-cron", "action-scheduler"]
repo_paths: ["modules/crm-webhooks/crm-webhooks.php", "modules/cdn/cdn.php", "modules/headless/headless.php"]
tags: ["wordpress", "02-architecture"]
api_versions: []
---

# HTTP calls and background work

Use the WordPress HTTP API for integrations; inspect transport errors and HTTP statuses before parsing a response. Bound timeout, payload size, redirects, and retries. For operator/user-configurable destinations, validate schemes/hosts and consider safe HTTP helpers plus an explicit egress policy; a syntactically valid URL alone is not an SSRF defense.

Schedule slow delivery through a registered cron/queue callback. `wp_next_scheduled` helps prevent duplicate recurring events; arguments are part of event identity. Must-use modules cannot rely on deactivation hooks to clean up. Decide how stale jobs behave after disable/removal and how schema changes affect queued payloads.

## Local distinctions

`crm-webhooks` uses cron/Action Scheduler with HMAC and retries. `cdn` queues purges. `headless` revalidation is a short, non-blocking request: enqueue-like latency does not prove receipt, retries, or durability. `backups` declares policy and expects an external scheduler; enabling it does not install a timer.

WordPress cron is traffic-triggered. An external runner is needed when business jobs must progress on low-traffic sites. Action Scheduler must actually be installed/loaded and monitored when selected; a `function_exists` branch is not a queue provisioning system.

For each job define an event ID, minimum payload, idempotent receiver behavior, bounded attempts/backoff, terminal failure visibility, retention, and replay procedure. Test timeout, 429/500, invalid signature, duplicate event, service disabled, missing queue runner, and successful retry. Keep secrets and unnecessary personal data out of job args and logs.

## Official sources

- [http](https://developer.wordpress.org/plugins/http-api/) · [[90-Sources/http]]
- [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/) · [[90-Sources/safe-http]]
- [cron](https://developer.wordpress.org/plugins/cron/) · [[90-Sources/cron]]
- [cron-schedule](https://developer.wordpress.org/plugins/cron/scheduling-wp-cron-events/) · [[90-Sources/cron-schedule]]
- [system-cron](https://developer.wordpress.org/plugins/cron/hooking-wp-cron-into-the-system-task-scheduler/) · [[90-Sources/system-cron]]
- [action-scheduler](https://actionscheduler.org/usage/) · [[90-Sources/action-scheduler]]

## Repository evidence

- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
- [modules/cdn/cdn.php](<../../modules/cdn/cdn.php>)
- [modules/headless/headless.php](<../../modules/headless/headless.php>)
