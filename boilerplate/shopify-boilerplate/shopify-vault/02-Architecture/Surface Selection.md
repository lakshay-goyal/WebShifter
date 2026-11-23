---
title: "Choose the correct Shopify surface"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Decision matrix prevents UI, backend logic, authentication, and payment capabilities from being conflated."
sources: ["apps-overview", "checkout-extensions", "functions", "payments", "sidekick"]
repo_paths: []
tags: ["shopify", "architecture"]
api_versions: ["2026-10"]
---

# Choose the correct Shopify surface

| Requirement | Primary surface | Avoid |
|---|---|---|
| Branded headless buyer pages | Hydrogen + Storefront API | Admin API in browser; treating Liquid theme docs as React code |
| Native buyer app | Public Storefront API + Checkout Kit | Admin/private tokens in app; assuming Expo Go supports native kit |
| Merchant application settings | Embedded App Home + authenticated backend | Trusting a posted shop domain as tenant identity |
| Product action inside Admin | Admin UI extension | Rendering arbitrary host DOM or sharing storefront CSS |
| Information/shipping/payment checkout UI | Checkout UI extension, eligible plan | Assuming a widget can process a payment or set final totals |
| Customer order/account enhancement | Customer Account UI extension | Reusing merchant session auth for buyers |
| In-person store workflow | POS UI extension | Treating POS target APIs as checkout UI APIs |
| Deterministic checkout rule | Supported Function target | Model calls or external network in the ordinary run path |
| Store event → external action | Events/webhook + durable job or Flow | Long synchronous work inside webhook response |
| Post-purchase offer | Post-purchase extension and approved lifecycle | Treating Thank you blocks as charge authorization |
| Customer behavioral events | Shopify analytics/privacy + web pixel | DOM scraping inside strict sandbox; duplicate conversion events |
| Merchant assistant integration | Sidekick data/actions extensions | Treating buyer-agent UCP auth as merchant authorization |
| Agent buying across stores | UCP profiles + negotiated MCP tools | Assuming discovery equals permission to buy |
| Merchant theme customization | Theme/Liquid or theme app extension | Adding a theme scaffold into Hydrogen without requirement |
| Hosted payment provider integration | Payments Apps program/API if eligible | Using payment-customization Function as a gateway |

## Selection procedure

Identify the actor, Shopify-owned surface, authoritative resource, timing requirement, and needed authorization. Confirm plan/distribution/target availability before building. Read the local extension TOML and API version. Define code and merchant activation together. Then write acceptance cases covering missing scopes, not-installed state, empty input, rejected mutation, and inactive resource.

For a feature spanning multiple surfaces, assign one owner to the shared business rule and a stable configuration schema. For example, an admin page saves validated discount configuration; a Function reads that configuration; a checkout block displays a message; background jobs track outcomes. Copying rule logic into all three UIs causes inconsistent eligibility and amounts.

Prefer an existing merchant service when operational needs exceed the scaffold: subscriptions, tax, returns, loyalty, email, or a payment provider need lifecycle integration and configuration, not merely a UI component.

## Related notes

[[06-Commerce/Service Selection]] · [[05-Extensions/Extension Lifecycle]] · [[02-Architecture/Service Map]]

## Official sources

- [apps-overview](https://shopify.dev/docs/apps/build) · [[90-Sources/apps-overview]]
- [checkout-extensions](https://shopify.dev/docs/api/checkout-ui-extensions/2026-10) · [[90-Sources/checkout-extensions]]
- [functions](https://shopify.dev/docs/apps/build/functions) · [[90-Sources/functions]]
- [payments](https://shopify.dev/docs/apps/build/payments) · [[90-Sources/payments]]
- [sidekick](https://shopify.dev/docs/apps/build/sidekick) · [[90-Sources/sidekick]]
