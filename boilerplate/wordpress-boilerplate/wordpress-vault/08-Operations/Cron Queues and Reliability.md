---
title: "Cron, queues, and reliability"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Prove that scheduled jobs execute and that failures become visible."
sources: ["cron", "cron-schedule", "system-cron", "action-scheduler"]
repo_paths: ["docs/runbooks/deployment.md", "modules/privacy/privacy.php", "modules/forms/forms.php", "modules/cdn/cdn.php", "modules/crm-webhooks/crm-webhooks.php"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Cron, queues, and reliability

## Operational gates

A callback must be registered, an event/action must be scheduled, a runner must execute it, and its result must be observable. Scheduling alone proves only intent. WP-Cron is triggered by traffic; important low-traffic workloads need a system/host runner. Avoid running multiple uncontrolled schedulers that duplicate work.

The deployment runbook suggests a periodic WP-CLI due-events runner with normal WP-Cron disabled. Set that policy in the actual environment and confirm the path/user/working directory. Do not flip the setting before the replacement runner works. Action Scheduler requires a loaded library and monitoring; optional helper detection does not provision it.

## Workloads here

Forms cleanup, privacy pruning/anonymization, webhook delivery/pruning, and CDN purges rely on background execution. Backups run outside WordPress via infrastructure. Headless non-blocking HTTP is a distinct mechanism with no guaranteed durable queue.

Check scheduled event/action age, failures, next-run times, retry count, batch duration, backlog, and resource use. Keep arguments minimal and secret-free. Define behavior when a module is disabled or upgraded while jobs remain queued. Use stable schemas or a migration/retirement strategy.

Test with real due work, a paused runner, remote 500/timeout, duplicate delivery, and module absence. Bound batches and retries; record terminal failures and replay procedures. Do not “fix” a backlog by repeatedly rerunning jobs without confirming idempotency.

## Official sources

- [cron](https://developer.wordpress.org/plugins/cron/) · [[90-Sources/cron]]
- [cron-schedule](https://developer.wordpress.org/plugins/cron/scheduling-wp-cron-events/) · [[90-Sources/cron-schedule]]
- [system-cron](https://developer.wordpress.org/plugins/cron/hooking-wp-cron-into-the-system-task-scheduler/) · [[90-Sources/system-cron]]
- [action-scheduler](https://actionscheduler.org/usage/) · [[90-Sources/action-scheduler]]

## Repository evidence

- [docs/runbooks/deployment.md](<../../docs/runbooks/deployment.md>)
- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/cdn/cdn.php](<../../modules/cdn/cdn.php>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
