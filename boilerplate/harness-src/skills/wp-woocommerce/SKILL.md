<!-- harness-src platforms=wordpress -->
---
name: wp-woocommerce
description: WooCommerce rules for WordPress service modules and theme code (HPOS, CRUD objects, Store API vs /wc/v3, Action Scheduler, checkout test matrix). Use before writing or reviewing code that reads or changes products, carts, orders or payments.
---

# Skill — WooCommerce work

- Declare HPOS compatibility in a service module's `before_woocommerce_init` hook.
- Use `wc_get_orders`, `wc_get_product`, CRUD objects and `save()`.
- Use the Store API for shopper/session data; `/wc/v3` is privileged only.
- Never embed consumer keys in a frontend or mobile bundle.
- Test: variable product, cart, coupon, shipping, checkout, order, refund.
- Test with the real payment/checkout extension combination, not only unit code.
- Background sync goes through Action Scheduler or scheduled events.
- Guard all Woo functions with `class_exists` so a non-Woo composition boots.
