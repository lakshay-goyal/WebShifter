---
title: "Backups, restore, and migration"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Separate declared backup policy from scheduled copies and a proven recovery process."
sources: ["backups", "migration", "multisite"]
repo_paths: ["modules/backups/README.md", "infrastructure/scripts/backup.sh", "docs/runbooks/client-delivery.md"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Backups, restore, and migration

The backups module is configuration-only. The current backup script exports the database and archives uploads locally. It does not implement the complete declared cadence, retention, off-host destination, encryption, alerts, or restore verification. Assign those to an actual platform scheduler/wrapper and monitor them.

## Recovery contract

Record recoverable data, backup frequency, maximum acceptable loss, restore time target, encryption/key custody, retention, off-host copies, and who can restore. Preserve database, uploads, source/lock/composition/manifest, and separately managed environment secrets. Never put dumps or credentials in the vault or release repo.

A recovery drill restores to an isolated environment with distinct credentials and blocked/safe external side effects. Confirm core boots, media resolves, editor/login work, relevant forms/mail/checkout/integrations behave safely, and jobs do not replay production events accidentally. A successful archive command is not restore evidence.

## Migration discipline

Bedrock paths/home/site URLs and serialized database values need a WordPress-aware migration plan. Review search-replace in dry-run mode, backups, domain redirects, upload paths, caches, cron, mail/webhook/gateway destinations, and indexing. Avoid naive SQL text replacement that corrupts serialized data.

Unrelated clients always receive separate repositories, databases, secrets, and user tables. Multisite is a deliberate organizational network feature; it shares user identity and does not satisfy this repository's client-isolation model.

## Official sources

- [backups](https://developer.wordpress.org/advanced-administration/security/backup/) · [[90-Sources/backups]]
- [migration](https://developer.wordpress.org/advanced-administration/upgrade/migrating/) · [[90-Sources/migration]]
- [multisite](https://developer.wordpress.org/advanced-administration/multisite/) · [[90-Sources/multisite]]

## Repository evidence

- [modules/backups/README.md](<../../modules/backups/README.md>)
- [infrastructure/scripts/backup.sh](<../../infrastructure/scripts/backup.sh>)
- [docs/runbooks/client-delivery.md](<../../docs/runbooks/client-delivery.md>)
