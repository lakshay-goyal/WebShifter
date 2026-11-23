# Shopify service routing

Every selected PRD service receives its own requirement, data contract, implementation/activation tasks, admin settings and verification evidence. Services may be broader than a storefront.

| Requirement | Likely owner to investigate | Distinct evidence |
|---|---|---|
| Product/content management, custom merchant tools | Existing native admin, metafields/metaobjects, authenticated embedded app | Role checks, persistence, actual consumer and admin editing |
| Discounts, delivery/payment rules, checkout validation | Selected Shopify Function type plus activation/configuration | Versioned input tests, build, resource activation, real rule execution |
| Checkout/customer-account/POS UI | Matching extension and supported target | Eligibility, editor/device placement, actual buyer/merchant action |
| Marketing/consent/reviews/search/subscriptions/booking | Native feature or qualifying marketplace app first | Required headless API, selected plan, data/rendering integration, events |
| CRM/ERP/fulfillment/support/reporting | App/webhook connector and durable background service | Verified signatures/identity, duplicate/retry handling, actual destination state |
| Flow automation | Function/Flow scaffold plus authenticated runtime endpoint | Configured workflow, endpoint action and failure handling |
| Analytics pixels | Selected supported analytics integration/pixel | Consent behavior, activation and network/event evidence |
| AI, Sidekick, UCP | Explicitly scoped authenticated service/tools and selected targets | Real access controls, tool behavior, safe merchant/buyer actions, failure tests |
| Native mobile | apps/mobile and public commerce APIs | Device checkout/accounts/deep links, remote content/design |

Confirm current Shopify APIs, schemas, eligibility and extension contracts using the Shopify AI Toolkit as required by app instructions. Read live official docs before integration changes. The starter includes scaffolds, not all these completed services. A health endpoint or policy constant is not a working AI assistant; a Flow placeholder URL is not an executable workflow.

For custom work, define service boundaries before spawning workers. Cover tenant isolation, scopes, auth/session checks, input validation, idempotency, retries/dead-letter/manual recovery, rate limits, logs/retention and rollback proportional to the service. Store private keys only server-side. Client-controlled fields need authenticated admin controls and runtime bindings. Use actual selected API contracts rather than invented generic endpoints.

For app/plugin development requested explicitly, document distribution and install method. Merchant-specific custom app work differs from public marketplace distribution; do not promise public listing/review as automatic. Tests and activation must target the selected deployment model. New services must not become unconditional template dependencies for every client.
