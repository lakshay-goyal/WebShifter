---
title: "Change commerce behavior"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Preserve Woo data/session rules and verify the complete purchase path."
sources: ["woo-hpos", "woo-crud", "woo-store-api", "woo-checkout-fields"]
repo_paths: ["modules/woocommerce", "modules/privacy", "modules/crm-webhooks"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Change commerce behavior

1. Read [[06-Integrations/WooCommerce and HPOS]], [[06-Integrations/Store API and Checkout]], the Woo service, and the actual plugin/version/extension list.
2. Identify classic versus Checkout Block, storage mode, gateway, shipping/tax rules, cart identity and downstream mail/CRM/privacy effects.
3. Implement in the owning service with Woo CRUD/supported extension APIs. Keep privileged credentials server-side. Do not infer Block Checkout behavior from classic field filters.
4. Review cache bypass and mini-cart refresh after fragments changes. Define pricing/shipping rules with real example totals.
5. Test variable product, stock, coupon, shipping/address/taxes, guest/signed-in validation, declined/retried payment, completed test order, status/webhook/mail and relevant refund.
6. Run structural/PHP checks, sync/health, capture browser/test-order evidence without customer secrets, update the gap register and log.

Do not claim commerce verification if Woo is absent from the selected runtime or no checkout was completed.

## Official sources

- [woo-hpos](https://developer.woocommerce.com/docs/features/high-performance-order-storage/) · [[90-Sources/woo-hpos]]
- [woo-crud](https://developer.woocommerce.com/docs/best-practices/data-management/crud-objects/) · [[90-Sources/woo-crud]]
- [woo-store-api](https://developer.woocommerce.com/docs/apis/store-api/) · [[90-Sources/woo-store-api]]
- [woo-checkout-fields](https://developer.woocommerce.com/docs/block-development/tutorials/how-to-additional-checkout-fields-guide/) · [[90-Sources/woo-checkout-fields]]

## Repository evidence

- [modules/woocommerce](<../../modules/woocommerce>)
- [modules/privacy](<../../modules/privacy>)
- [modules/crm-webhooks](<../../modules/crm-webhooks>)
