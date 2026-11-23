---
title: "Marketing, CRM, loyalty, reviews, and support"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Compose client-selected services around consent, identity, events, and privacy lifecycle."
sources: ["pixels", "customer-privacy", "app-privacy", "protected-data", "flow", "events", "orders"]
repo_paths: ["docs/activation.md", "apps/admin/extensions/analytics-pixel", "apps/admin/extensions/workflow-action"]
tags: ["shopify", "commerce"]
api_versions: []
---

# Marketing, CRM, loyalty, reviews, and support

The template includes analytics plumbing, a pixel scaffold, Flow scaffolds, and an AI policy shell. It does not include a production email/SMS service, CRM, loyalty ledger, review platform, helpdesk, or returns portal. Select each service from client requirements and ingest its actual API/security/retention documentation.

## Common integration contract

Define authoritative customer/order IDs, verified shop ownership, allowed event purposes, consent state, destination fields, deduplication keys, deletion/unsubscribe behavior, reconciliation, and outage handling. Use durable events/jobs; do not put email/CRM calls in checkout rendering or hold a webhook open while sending a campaign.

Marketing consent is not interchangeable with account login, acceptance of terms, or a successful order. Respect Shopify privacy signals and the selected provider's subscription/unsubscribe semantics. Minimize personal data and fan out privacy requests to destinations, logs, and stored job payloads.

## Service-specific concerns

- **CRM:** choose field ownership and conflict rules, preserve external mappings, avoid sync loops, handle merged/deleted customer records and delayed order events.
- **Email/SMS:** use authenticated backend provider credentials, opt-in/withdrawal, suppression, rate limits, idempotent send scheduling, and safe campaign preview/approval.
- **Loyalty:** treat points/credits as a ledger with idempotent accrual/redemption, reversals on refunds/returns, abuse controls, and supported Shopify discount integration. A browser counter is not a balance authority.
- **Reviews:** link verified product/order context appropriately, moderate content, prevent injected HTML, and never fabricate ratings/structured data.
- **Support/returns:** verify buyer order ownership, avoid exposing cross-customer history, and separate return request, refund approval, shipping label, and restock transitions.
- **Analytics:** choose one event owner per destination and preserve attribution/consent; do not duplicate purchase conversion from pixels, native callbacks, and server events without deduplication.

## Acceptance

Exercise install/configure, missing permission, duplicate event, provider outage/retry, unsubscribe/withdrawal, privacy deletion, refund reversal, cross-shop denial, and reconciliation. Record merchant workflow and operational ownership. A generated admin page or workflow definition is not service activation.

## Related notes

[[09-Playbooks/Integrate an External Service]] · [[08-Operations/Privacy and Data Lifecycle]] · [[03-Storefront/Analytics and Consent]]

## Official sources

- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]
- [customer-privacy](https://shopify.dev/docs/api/customer-privacy) · [[90-Sources/customer-privacy]]
- [app-privacy](https://shopify.dev/docs/apps/build/privacy-law-compliance) · [[90-Sources/app-privacy]]
- [protected-data](https://shopify.dev/docs/apps/launch/protected-customer-data) · [[90-Sources/protected-data]]
- [flow](https://shopify.dev/docs/apps/build/flow) · [[90-Sources/flow]]
- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]
- [orders](https://shopify.dev/docs/apps/build/orders-fulfillment) · [[90-Sources/orders]]

## Repository evidence

- [docs/activation.md](../../docs/activation.md)
- [apps/admin/extensions/analytics-pixel](../../apps/admin/extensions/analytics-pixel)
- [apps/admin/extensions/workflow-action](../../apps/admin/extensions/workflow-action)
