---
title: "Webhooks, signatures, and idempotency"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Preserve event identity and verify raw-body signatures across retries and receiver failures."
sources: ["http", "safe-http", "cron-schedule", "action-scheduler"]
repo_paths: ["modules/crm-webhooks/README.md", "modules/crm-webhooks/crm-webhooks.php", "modules/headless/README.md"]
tags: ["wordpress", "06-integrations"]
api_versions: []
---

# Webhooks, signatures, and idempotency

## Implemented boundary

`crm-webhooks` emits selected order/user/form/publish events to configured endpoints, schedules delivery, signs requests, retries failures, and keeps a private capped/retained delivery log. It is disabled by default and requires endpoint configuration. `POST /agency/v1/webhooks/test` is an administrator action that queues work; its 202 response does not prove remote acceptance.

Read the module README/code for the exact signature headers and signing input. The headless revalidation signature uses `timestamp + "." + rawBody`; do not assume another module uses the same signature contract. The receiver must verify the received bytes with constant-time comparison, validate freshness where the protocol supports it, and reject malformed input before mutating state.

## Receiver design guidance

Use a stable event/delivery identity and a durable idempotency record so retries do not repeat the business action. Return success only after accepting responsibility. Distinguish retriable transport/429/5xx failures from terminal validation/auth errors. Keep replay controlled and observable. Define schema version, data minimization, retention, and deletion/export obligations.

## Verify end to end

Trigger one real supported event, execute the scheduled job, inspect sanitized delivery metadata, verify the receiver signature, then simulate timeout/500/duplicate/tampering. Check that a secret never appears in job args or logs. Disabling the module, changing endpoint secrets, or removing a receiver can affect queued work; document the retirement/replay procedure.

External business schemas are not supplied by WordPress docs. Ingest the actual CRM/ERP contract separately and keep the connector client-specific unless reusable.

## Official sources

- [http](https://developer.wordpress.org/plugins/http-api/) · [[90-Sources/http]]
- [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/) · [[90-Sources/safe-http]]
- [cron-schedule](https://developer.wordpress.org/plugins/cron/scheduling-wp-cron-events/) · [[90-Sources/cron-schedule]]
- [action-scheduler](https://actionscheduler.org/usage/) · [[90-Sources/action-scheduler]]

## Repository evidence

- [modules/crm-webhooks/README.md](<../../modules/crm-webhooks/README.md>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
- [modules/headless/README.md](<../../modules/headless/README.md>)
