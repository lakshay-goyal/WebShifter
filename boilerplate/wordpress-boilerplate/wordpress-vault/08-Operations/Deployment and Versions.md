---
title: "Deployment and version discipline"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Build reproducible artifacts and test the selected composition in staging."
sources: ["wp-cli", "hardening", "migration"]
repo_paths: ["wordpress/site/composer.json", "wordpress/site/composer.lock", "docs/runbooks/deployment.md", "infrastructure/scripts/setup-wordpress.sh"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Deployment and version discipline

Composer manages core and Bedrock dependencies; the lock file supplies exact resolved versions. WordPress.org plugins selected by setup have a separate install/version lifecycle. A `requiresPlugins` slug does not prove the installed version matches a manifest's Composer constraint. Check both paths in [[01-Repository/Version Matrix]].

## Release artifact

Generate the selected modules, install dependencies from lock in CI, assemble the site with correct `web/` document root, preserve uploads/runtime data outside disposable releases, and supply environment secrets separately. Keep prior artifact/manifest/lock/config identity for rollback. Core, vendor, generated mu-plugins, and installed plugins are not hand-edited source.

Bedrock separates public home from core site URL (`/wp`). Verify redirects, REST/permalinks, admin/login, asset URLs, TLS/proxy headers, and filesystem permissions after changing host paths. Do not copy generic root-WordPress instructions without adapting paths.

## Staging gates

Validate composition and all blocks, lint affected PHP, regenerate/boot loader, then test editor, forms/mail, consent, search/redirects, relevant jobs/integrations, and cart/checkout if selected. A version upgrade can change block/editor/checkout/API contracts independently.

Deploy code and planned migrations in a defined order. Code rollback may not reverse a data migration; define backup/reversal/reconciliation beforehand. Record actual production smoke evidence and watch business outcomes after release. No deployment was performed by creating this vault.

## Official sources

- [wp-cli](https://developer.wordpress.org/cli/commands/) · [[90-Sources/wp-cli]]
- [hardening](https://developer.wordpress.org/advanced-administration/security/hardening/) · [[90-Sources/hardening]]
- [migration](https://developer.wordpress.org/advanced-administration/upgrade/migrating/) · [[90-Sources/migration]]

## Repository evidence

- [wordpress/site/composer.json](<../../wordpress/site/composer.json>)
- [wordpress/site/composer.lock](<../../wordpress/site/composer.lock>)
- [docs/runbooks/deployment.md](<../../docs/runbooks/deployment.md>)
- [infrastructure/scripts/setup-wordpress.sh](<../../infrastructure/scripts/setup-wordpress.sh>)
