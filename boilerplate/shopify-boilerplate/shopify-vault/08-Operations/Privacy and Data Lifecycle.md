---
title: "Privacy, protected data, and deletion"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Make retention, access, compliance handlers, logs, jobs, and vendors part of one lifecycle."
sources: ["app-privacy", "protected-data", "customer-privacy", "app-security"]
repo_paths: ["apps/admin/prisma/schema.prisma", "apps/admin/app/routes/webhooks.customers.data_request.tsx", "apps/admin/app/routes/webhooks.customers.redact.tsx", "apps/admin/app/routes/webhooks.shop.redact.tsx", "apps/admin/app/routes/webhooks.app.uninstalled.tsx", "apps/admin/app/routes/webhooks.products.update.tsx"]
tags: ["shopify", "operations"]
api_versions: []
---

# Privacy, protected data, and deletion

## Shopify requirements and scope

App Store apps must handle mandatory `customers/data_request`, `customers/redact`, and `shop/redact` compliance webhooks, including signature validation, even when they collect no customer data. The template declares and handles these topics. A handler returning 200 is not proof that all present/future copies are exported/deleted correctly.

Protected customer/order data can require field access configuration and review. Request only fields needed for the implemented feature and handle redacted/denied responses. Read current requirements for the chosen distribution/data level; a dev-store success does not imply production approval.

## Data inventory

Inventory sessions/access-refresh tokens, merchant identity fields, customer/order projections, webhook/Flow inbox records, jobs/retry payloads, analytics events, AI prompts/tool transcripts, exports, vendor mappings, logs, support records, and backups. For each, record purpose, fields, tenant/subject key, access, encryption, retention, export/deletion path, and external recipients.

The Prisma Session model includes tokens and merchant identity attributes. Several privacy routes currently log full payloads, and the product Event route logs its data. Those logs are part of the data lifecycle; do not call the app “stores no personal data” while ignoring sessions/logs.

## Request processing

Verify the request, identify the right shop/customer, locate relevant copies without overbroad deletion, schedule durable work, propagate to processors/vendors, and record completion with minimal identifiers. Uninstall needs installation cleanup and stopped jobs/integrations in addition to session removal. Handle repeated/late requests and legal/operational retention according to the merchant's actual policy and current requirements.

Consent controls behavioral collection/destinations; it does not replace data-subject request handling. Avoid exporting customer data into this general boilerplate vault or immutable raw source archive. Keep private client records in access-controlled client storage.

## Verification

Test invalid HMAC, no-data subject, existing subject across DB/log/jobs/vendor, duplicate request, failed vendor deletion/retry, uninstall, and reinstall. Confirm the final data state and retention exceptions are recorded through the authorized privacy process. No legal interpretation or authenticated deletion was performed in this documentation task.

## Related notes

[[04-Admin/Events and Webhooks]] · [[06-Commerce/Marketing CRM and Loyalty]] · [[08-Operations/Security]]

## Official sources

- [app-privacy](https://shopify.dev/docs/apps/build/privacy-law-compliance) · [[90-Sources/app-privacy]]
- [protected-data](https://shopify.dev/docs/apps/launch/protected-customer-data) · [[90-Sources/protected-data]]
- [customer-privacy](https://shopify.dev/docs/api/customer-privacy) · [[90-Sources/customer-privacy]]
- [app-security](https://shopify.dev/docs/apps/build/security) · [[90-Sources/app-security]]

## Repository evidence

- [apps/admin/prisma/schema.prisma](../../apps/admin/prisma/schema.prisma)
- [apps/admin/app/routes/webhooks.customers.data_request.tsx](../../apps/admin/app/routes/webhooks.customers.data_request.tsx)
- [apps/admin/app/routes/webhooks.customers.redact.tsx](../../apps/admin/app/routes/webhooks.customers.redact.tsx)
- [apps/admin/app/routes/webhooks.shop.redact.tsx](../../apps/admin/app/routes/webhooks.shop.redact.tsx)
- [apps/admin/app/routes/webhooks.app.uninstalled.tsx](../../apps/admin/app/routes/webhooks.app.uninstalled.tsx)
- [apps/admin/app/routes/webhooks.products.update.tsx](../../apps/admin/app/routes/webhooks.products.update.tsx)
