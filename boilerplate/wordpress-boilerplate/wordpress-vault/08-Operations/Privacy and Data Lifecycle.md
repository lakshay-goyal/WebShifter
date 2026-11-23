---
title: "Privacy, retention, export, and erasure"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Trace personal data across WordPress, external services, logs, and backups."
sources: ["privacy", "privacy-exporters", "privacy-erasers"]
repo_paths: ["modules/privacy/privacy.php", "modules/forms/forms.php", "modules/email/email.php", "modules/crm-webhooks/crm-webhooks.php"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Privacy, retention, export, and erasure

WordPress provides personal-data exporter/eraser integration hooks; plugins still need to implement their own data model and paginated callbacks. Export callbacks identify groups/items/data and indicate completion; erasers report removed/retained data and explanatory messages. Do not assume one user deletion covers plugin CPTs, external systems, mail, or backup copies.

## Local lifecycle

The privacy module can suppress avatars, anonymize eligible Woo orders/comments, prune form submissions, and integrate forms with export/erase. The forms module has its own retention cleanup. Review both policies and actual stored metadata; the strictest active deletion job can win regardless of the intended business lifetime.

A scheduled deletion requires an active module and a functioning cron runner. Batch work must remain bounded and avoid skipping rows while deleting a paginated collection. An export/erase lookup should handle contact identities that have no WordPress account. Woo data changes must use CRUD and respect the active storage mode.

## Integration responsibilities

Record purpose, owner, fields, recipients, retention, access, and deletion/export behavior for submissions, orders, CRM webhooks, SMTP logs, 404/request logs, analytics, and backups. External destinations need their own contract and operational process. Legal retention decisions require the client's policy; this wiki does not assign a universal retention period.

Verify export pagination, retained-data explanation, erased data, repeated execution, no unnecessary logs, scheduled pruning, and Woo compatibility in staging. Backups need controlled access/lifetime and restore-time handling so erased personal data is not silently reintroduced into an active system.

## Official sources

- [privacy](https://developer.wordpress.org/plugins/privacy/) · [[90-Sources/privacy]]
- [privacy-exporters](https://developer.wordpress.org/plugins/privacy/adding-the-personal-data-exporter-to-your-plugin/) · [[90-Sources/privacy-exporters]]
- [privacy-erasers](https://developer.wordpress.org/plugins/privacy/adding-the-personal-data-eraser-to-your-plugin/) · [[90-Sources/privacy-erasers]]

## Repository evidence

- [modules/privacy/privacy.php](<../../modules/privacy/privacy.php>)
- [modules/forms/forms.php](<../../modules/forms/forms.php>)
- [modules/email/email.php](<../../modules/email/email.php>)
- [modules/crm-webhooks/crm-webhooks.php](<../../modules/crm-webhooks/crm-webhooks.php>)
