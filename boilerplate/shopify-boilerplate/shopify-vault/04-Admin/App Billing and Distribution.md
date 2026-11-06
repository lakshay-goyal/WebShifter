---
title: "App billing and distribution"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Separate merchant app charges from buyer checkout and verify entitlement lifecycles."
sources: ["app-billing", "app-distribution", "app-review", "functions", "flow"]
repo_paths: ["apps/admin/app/shopify.server.ts", "apps/admin/shopify.app.toml"]
tags: ["shopify", "admin"]
api_versions: []
---

# App billing and distribution

The admin configuration currently declares App Store distribution but has placeholder client/app URLs. That does not establish a public listing, approved billing model, or installed app. Distribution choices affect eligibility, installation, app review, and some Functions/Flow capabilities.

## Two distinct money paths

Buyer checkout uses Shopify commerce checkout/payment providers for merchant sales. App billing charges the merchant for the app under Shopify's supported billing/pricing mechanisms. Neither a cart mutation nor a checkout payment-customization Function implements merchant app subscriptions.

Choose the supported pricing path for the actual app/distribution model from current Shopify billing documentation. Managed pricing and API-driven billing requirements may change; do not create a generic recurring-charge flow from old snippets. Any charge must be approved by the authorized merchant and tied to the correct installation.

## Entitlements

Persist or derive the actual active subscription/plan state and permitted features. Handle trial, pending approval, active, cancelled, frozen/declined, uninstall/reinstall, changed plan, and ambiguous network result. Validate entitlement server-side for privileged operations; hiding a button is not enforcement.

Avoid granting service permanently because a return URL loaded or a client posted a plan name. Use returned billing state/current installation data and documented lifecycle notifications. Usage-based charges need a clear meter, bounds, idempotency, and merchant-approved terms.

## Review and activation

Read current App Store requirements, privacy/protected-data obligations, installation/auth rules, support/listing requirements, and pricing disclosures for the chosen app. Custom-client distribution is a separate delivery decision from publishing a multi-merchant SaaS app. Generated extension capabilities can have plan/distribution restrictions.

This template contains no complete billing/entitlement module. Implement one only when required by the client's business model, with test charges, cancellation tests, rollback behavior, and actual merchant authorization.

## Related notes

[[06-Commerce/Payments and Refunds]] · [[05-Extensions/Extension Lifecycle]] · [[09-Playbooks/Launch a Client Store]]

## Official sources

- [app-billing](https://shopify.dev/docs/apps/launch/billing) · [[90-Sources/app-billing]]
- [app-distribution](https://shopify.dev/docs/apps/launch/distribution) · [[90-Sources/app-distribution]]
- [app-review](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements) · [[90-Sources/app-review]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [flow](https://shopify.dev/docs/apps/build/flow) · [[90-Sources/flow]]

## Repository evidence

- [apps/admin/app/shopify.server.ts](../../apps/admin/app/shopify.server.ts)
- [apps/admin/shopify.app.toml](../../apps/admin/shopify.app.toml)
