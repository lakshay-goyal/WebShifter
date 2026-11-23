---
title: "Integrate an external service"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Add a narrow client-aware connector with verified authentication, delivery, retries, and ownership."
sources: ["http", "safe-http", "cron"]
repo_paths: ["modules/crm-webhooks", "modules/cdn", "modules/headless"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Integrate an external service

1. Read [[02-Architecture/Data Ownership]], [[02-Architecture/HTTP and Background Work]], [[06-Integrations/Webhooks and Idempotency]], and the actual provider documentation.
2. Choose the source of truth per field, event/schema version, identity/tenant boundary, credentials, minimum payload, retry/idempotency, retention, and reconciliation procedure.
3. Reuse `crm-webhooks` for suitable outbound events; create a client-specific integration block for provider-specific behavior. Do not make one client's connector a universal dependency.
4. Store secrets outside config/Git, use server-held credentials, validate destinations, bound HTTP and background work, and redact logs.
5. Configure an actual job runner and receiver. Test real event success, denied auth/tampering, duplicate event, timeout/429/500, terminal failure, replay, and absence of optional dependencies.
6. Verify the provider outcome and record IDs/status without secrets. Update service map, integration note, source dossier, capability/consistency registers and log; lint/audit.

A queued event is not a CRM record, and a generic webhook transport does not define the provider's business schema.

## Official sources

- [http](https://developer.wordpress.org/plugins/http-api/) · [[90-Sources/http]]
- [safe-http](https://developer.wordpress.org/reference/functions/wp_safe_remote_post/) · [[90-Sources/safe-http]]
- [cron](https://developer.wordpress.org/plugins/cron/) · [[90-Sources/cron]]

## Repository evidence

- [modules/crm-webhooks](<../../modules/crm-webhooks>)
- [modules/cdn](<../../modules/cdn>)
- [modules/headless](<../../modules/headless>)
