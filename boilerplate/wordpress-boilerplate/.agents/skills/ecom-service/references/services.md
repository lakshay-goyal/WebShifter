# Complete service delivery

A PRD requirement is a first-class deliverable whether or not it sells products. Map every selected service to owner, storage, admin controls, integration contract, acceptance tests, activation and operational support.

| Domain | Start with | Verify actual boundary |
|---|---|---|
| Commerce/bookings/membership/downloads | Woo native behavior plus evaluated extensions | Order/reservation/entitlement, payment and access enforcement |
| Content/publishing/localization | Native content model/editor and evaluated plugins | Editor changes, publication, language routing and visibility |
| Forms/email/CRM | Existing forms/email/crm-webhooks modules | Validation, message arrival, lead persistence, retry/duplicates |
| Analytics/marketing | Existing analytics/consent plus selected provider | Consent-network behavior and received events |
| SEO/media/search | Existing owning modules | Output/indexability, responsive assets, query behavior |
| Backups/CDN/headless | Existing modules plus actual infrastructure | Restore, invalidation, receiver freshness, failure recovery |
| AI/MCP/automation | Authenticated selected transport/tools/provider | Permission isolation, bounded writes, real results and failures |
| Mobile | Separate app/backend contract | Device identity, checkout, notifications and content updates |
| Custom internal workflow | Dedicated module or distributable plugin | End-to-end state transitions and real operator UI |

Existing modules are capabilities, not proof of activation. Plugin selection precedes custom duplication. A normal plugin needs install/activate/upgrade/uninstall behavior appropriate to retained client data; a MU module uses explicit idempotent migrations because normal activation hooks do not run. Add declared dependencies, settings and docs; never mutate generated loaders.

Use scoped APIs/hooks instead of editing third-party plugin/core files. Put slow remote work into retryable background jobs, define idempotency and bounded timeouts, and verify failure reporting. Client-specific customization must not become a mandatory dependency of unrelated clients.
