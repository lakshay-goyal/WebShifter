---
title: "Playbook — launch a client store"
type: "playbook"
updated: "2026-11-06"
status: "guidance"
summary: "Create an isolated client project, activate selected services, verify commerce, and hand over evidence."
sources: ["hydrogen-production", "hydrogen-oxygen", "app-deploy", "app-config", "app-privacy", "checkout-kit"]
repo_paths: ["README.md", "docs/activation.md", "docs/completion-record.md", ".github/workflows/validate.yml", "AGENTS.md"]
tags: ["shopify", "playbooks"]
api_versions: []
---

# Playbook — launch a client store

## Client isolation and scope

Create a separate client repository from this template. Choose required services/surfaces and remove or leave inactive unneeded scaffolds intentionally. Never copy another client's credentials, production identifiers, customer exports, or live configuration into the template. Record plan/distribution/access constraints before promising capability.

## Configure

Create/link the real app/storefront, install/grant required scopes, set app URLs/OAuth callbacks/webhook endpoints, provision durable backend/database/queues, configure worker bindings, and verify the storefront is in real-store mode. Configure merchant products/publications, Markets/languages/currency, payments/test mode, locations/shipping/tax, custom data, and selected services.

Implement then activate required extensions/resources: editor placement, enabled discount/customization/validation, Flow workflow/endpoint, pixel instance/settings/consent, Sidekick tools/destination, and POS device placement. Preserve reviewed extension identities.

Native clients need identifiers/scheme, public Storefront config, Customer Account OAuth where required, development builds, device checks, signing, and release process. The AI shell must remain local/unexposed until real auth/tools/limits exist.

## Verify

Run relevant/full code checks and extension build. Then complete real-store product→variant→cart→checkout→authoritative test order, customer login/refresh/logout, market pricing, discount/rule combinations, shipping/tax/payment failures, consent/analytics, webhook duplicate/retry/cleanup, and selected service reconciliation. Test native/POS separately where used.

Verify metadata/canonical/redirects/sitemap/robots as implemented, accessible UI, performance baseline, secret boundaries, protected-data access, and privacy deletion. Record pending checks rather than marking launch complete by inference.

## Deploy and hand over

Coordinate storefront host, admin backend, database migration, app configuration/extensions, activated resources, and native releases. Verify URLs and smoke paths after deployment. Keep rollback for each unit, operational owners, monitoring, credential rotation, backups/recovery, data lifecycle, and merchant instructions.

Update client completion records with commands, dates, versions, resource/placement evidence, and unresolved work. Update this boilerplate vault only with reusable generalized learning, never private client records. No live release was performed as part of creating the vault.

## Related notes

[[08-Operations/Verification Matrix]] · [[08-Operations/Environments and Deployment]] · [[06-Commerce/Service Selection]] · [[01-Repository/Consistency Register]]

## Official sources

- [hydrogen-production](https://shopify.dev/docs/storefronts/hydrogen/production-checklist) · [[90-Sources/hydrogen-production]]
- [hydrogen-oxygen](https://shopify.dev/docs/storefronts/hydrogen/deploy/oxygen) · [[90-Sources/hydrogen-oxygen]]
- [app-deploy](https://shopify.dev/docs/apps/launch/deployment) · [[90-Sources/app-deploy]]
- [app-config](https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration) · [[90-Sources/app-config]]
- [app-privacy](https://shopify.dev/docs/apps/build/privacy-law-compliance) · [[90-Sources/app-privacy]]
- [checkout-kit](https://shopify.dev/docs/storefronts/mobile/checkout-kit) · [[90-Sources/checkout-kit]]

## Repository evidence

- [README.md](../../README.md)
- [docs/activation.md](../../docs/activation.md)
- [docs/completion-record.md](../../docs/completion-record.md)
- [.github/workflows/validate.yml](../../.github/workflows/validate.yml)
- [AGENTS.md](../../AGENTS.md)
