---
title: "Investigate and recover"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Use a narrow incident workflow with sanitized evidence and verified recovery."
sources: ["debugging", "backups", "migration"]
repo_paths: [".agents/workflows/hotfix.md", "docs/runbooks/deployment.md"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Investigate and recover

1. Capture timestamp/environment/release, affected URL/user state, expected/actual behavior and sanitized errors. Read [[08-Operations/Observability and Diagnostics]] and the hotfix workflow.
2. Check selected composition/dependencies, recent changes, origin versus edge behavior, permission errors, cron backlog, mail/provider state, and source/version mismatches.
3. Reproduce in staging and identify the owning layer. Apply the smallest fix; keep unrelated refactoring out of the incident.
4. Run focused checks plus boot and the affected user journey. For integrations, confirm receiver/state; for commerce, confirm actual order semantics.
5. Deploy only through the approved project process. Use a known artifact/code rollback first when suitable; data migrations/restores need their explicit plan.
6. Verify recovery and monitor. File cause/fix/prevention, source evidence, consistency resolution and verification record; append log/lint.

Never use a production database restore as an unexamined shortcut: new orders/content/personal-data erasure may need reconciliation.

## Official sources

- [debugging](https://developer.wordpress.org/advanced-administration/debug/debug-wordpress/) · [[90-Sources/debugging]]
- [backups](https://developer.wordpress.org/advanced-administration/security/backup/) · [[90-Sources/backups]]
- [migration](https://developer.wordpress.org/advanced-administration/upgrade/migrating/) · [[90-Sources/migration]]

## Repository evidence

- [.agents/workflows/hotfix.md](<../../.agents/workflows/hotfix.md>)
- [docs/runbooks/deployment.md](<../../docs/runbooks/deployment.md>)
