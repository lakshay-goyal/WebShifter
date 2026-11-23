---
title: "Capability and activation matrix"
type: "repository"
updated: "2026-11-06"
status: "guidance"
summary: "Concrete capability inventory separates implemented behavior from scaffolds and merchant activation."
sources: []
repo_paths: ["README.md", "docs/activation.md", "docs/completion-record.md", "apps/admin/shopify.app.toml", "apps/storefront/app/lib/cart-handlers.ts"]
tags: ["shopify", "repository"]
api_versions: []
---

# Capability and activation matrix

A package, extension folder, or successful build proves local code exists. It does not prove installation, scopes, eligibility, merchant activation, or production behavior.

| Area | Observed local state | Missing or external work |
|---|---|---|
| Storefront browsing | Real data queries, product/options, collection filters, predictive search, cart UI | Real store link, channel publication, full-market queries, live checkout QA |
| Hydrogen accounts | OAuth/session handlers and account history page | Real customer client, HTTPS callbacks; cart buyer synchronization is not wired |
| Email automation | Optional persisted content/design/sequence editor, published revisions, authenticated event bridge and durable worker; see [[01-Repository/Email Automation Runtime]] | Per-client provider, scheduler, permissions and live acceptance; custom event surfaces need adapters |
| Embedded admin | App Bridge shell, authenticated sample feature | Real app link/install, feature routes, production host and DB |
| Admin action | `merchant-tools` product action scaffold | Merchant task, authentication of backend actions, target testing |
| Checkout/account/POS UI | Three generated surface extensions | Placement, settings, eligibility, real target/device QA |
| Functions | Discounts, delivery, payment, validation with fixtures | Business rules, resource creation/activation, combination/error tests |
| Flow | Trigger/action TOML scaffolds | Trigger invocation, real action endpoint, enabled workflow |
| Post-purchase | Generated post-purchase UI source | Offer eligibility and authorized changeset flow, review, placement |
| Pixel | Strict sandbox generated example | Required scopes, web pixel instance, settings, consent/destination tests |
| Sidekick | Data tool and intent scaffolds | Actual authorized data, destination UI, available-store testing |
| Webhooks / Events | Six routes, classic lifecycle/privacy plus product Events config | Durable inbox, duplicate handling, retries, reconciliation, logging minimization |
| Mobile | Product list + create cart + Checkout Kit present callbacks | Variant selection UI, buyer OAuth, account identity, development binaries, device QA |
| AI | Policy constant + health endpoint | Model/provider, auth, tools, orchestration, evaluation, deployment |
| UCP | `/.well-known/ucp` JSON discovery | Schema validation, profile, negotiation, auth, cart/checkout/order tools |
| Custom data / B2B / subscriptions / bundles | No implemented domain module | Definitions/settings, entitlements, schemas, client-specific UI and service integration |
| Shared tokens | Minimal JSON package plus separate web CSS tokens | Intentional mapping/generation; no current shared synchronization |
| SEO | Some route metadata / structured data | Audit product specificity, canonical/hreflang, sitemap/robots handlers |
| Theme | No theme tree | A separate client theme or theme extension if requested |

## Existing verification evidence

The historical completion record states that typechecks/builds passed, 12 Function tests and two commerce-client tests passed, and Expo doctor had one duplicate-React warning. Those are **prior recorded results**. They do not demonstrate real store orders, webhook retries, native checkout, deployment, or current merchant settings.

Record new results with command, date, environment, and observed outcome. Manual Shopify verification remains unperformed in this vault-building task. Use [[08-Operations/Verification Matrix]] to plan evidence for an actual feature.

## Related notes

[[05-Extensions/Extension Inventory]] · [[08-Operations/Verification Matrix]] · [[09-Playbooks/Launch a Client Store]]

## Repository evidence

- [README.md](../../README.md)
- [docs/activation.md](../../docs/activation.md)
- [docs/completion-record.md](../../docs/completion-record.md)
- [apps/admin/shopify.app.toml](../../apps/admin/shopify.app.toml)
- [apps/storefront/app/lib/cart-handlers.ts](../../apps/storefront/app/lib/cart-handlers.ts)

## WhatsApp support — 2026-11-22

Optional client-owned WhatsApp integration, visual workflow editing, durable session execution and admin history are implemented with local evidence. Provider/platform activation remains client-specific. [[01-Repository/WhatsApp Support Runtime]] records the supported scope and acceptance boundary.

## Marketing history update — 2026-11-22

[[01-Repository/Marketing History]] records the newly implemented customer/campaign reporting, signed email feedback, WhatsApp selection retention, staff access and reviewed template campaigns. Existing client deployments require the guide’s migration/provider setup and acceptance checks.
