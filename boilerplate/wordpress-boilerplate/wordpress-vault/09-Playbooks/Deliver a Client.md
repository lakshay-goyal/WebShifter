---
title: "Deliver a client from the boilerplate"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Use isolated composition, deployment, verification, and a reconciled vault handoff."
sources: ["wp-cli", "backups", "multisite"]
repo_paths: ["docs/runbooks/client-delivery.md", "docs/runbooks/deployment.md", "bin/agency.mjs"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Deliver a client from the boilerplate

1. Follow `docs/runbooks/client-delivery.md`: capture business/editorial/commerce/integration/privacy/availability requirements.
2. Choose the smallest composition and inspect its plan/validate/dependencies. Use native rendering/checkout unless a concrete need justifies headless.
3. Scaffold a separate repository and create distinct database/users/secrets/deployment. Never share unrelated clients through one WordPress user table.
4. Brand through token overrides, apply reviewed theme settings, create real content/navigation, configure required external services and jobs.
5. Handle the known vault-copy gap: current scaffold does not copy `wordpress-vault`. If handing off this vault, curate/copy it deliberately and reconcile notes, references, inventory and source baseline against the selected-only client tree. Do not imply absent modules are installed.
6. Run the runbook's complete quality gate: PHP/CLI/boot, editor/UI, forms/email, consent, selected commerce/integrations/AI/headless, backup restore and rollback.
7. Record actual enabled services, credentials' variable names, maintenance/restore/integration owners, known gaps and verification. Capture a fresh client inventory and lint its vault.

The template's health test is not a client's production acceptance test.

## Official sources

- [wp-cli](https://developer.wordpress.org/cli/commands/) · [[90-Sources/wp-cli]]
- [backups](https://developer.wordpress.org/advanced-administration/security/backup/) · [[90-Sources/backups]]
- [multisite](https://developer.wordpress.org/advanced-administration/multisite/) · [[90-Sources/multisite]]

## Repository evidence

- [docs/runbooks/client-delivery.md](<../../docs/runbooks/client-delivery.md>)
- [docs/runbooks/deployment.md](<../../docs/runbooks/deployment.md>)
- [bin/agency.mjs](<../../bin/agency.mjs>)
