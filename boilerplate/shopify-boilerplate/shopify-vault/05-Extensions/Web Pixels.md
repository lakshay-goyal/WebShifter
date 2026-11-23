---
title: "Web pixels and customer events"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Strict sandbox runtime, consent, scopes, pixel instance creation, and event deduplication."
sources: ["pixels", "pixel-api", "pixel-create", "customer-privacy", "checkout-kit-lifecycle"]
repo_paths: ["apps/admin/extensions/analytics-pixel/shopify.extension.toml", "apps/admin/extensions/analytics-pixel/src/index.js"]
tags: ["shopify", "extensions"]
api_versions: ["2026-10"]
---

# Web pixels and customer events

`analytics-pixel` is a strict `web_pixel_extension` with an `accountID` setting and generated subscription code. It is not an activated analytics account/instance. Read its exact API and settings shape before sending events to a destination.

## Runtime

Strict pixels run in a sandboxed worker, not the storefront DOM. Use Web Pixels APIs for contextual/browser functionality. Do not depend on `window.document`, scrape the host page, assume ordinary cookies/local storage, or load a vendor script that expects full DOM access. Custom lax pixels use a different sandbox and must not be conflated with app pixel behavior.

## Activation

Request the documented scopes (the current activation checklist identifies `write_pixels` and `read_customer_events`), implement settings validation, deploy the extension, create the web pixel instance with `webPixelCreate`, and confirm its returned state/userErrors. Scope grants and merchant settings need verification; a built extension alone receives no useful live destination data.

## Consent and data

Respect Shopify Customer Privacy and the declared data/purpose requirements. Define the destination schema, event ownership, identifiers, consent, retention, and deletion process. Exclude unnecessary customer identifiers and full cart/session secrets. Production pixel code should not log raw behavioral/customer payloads.

Coordinate with Hydrogen analytics so page/cart/conversion events are not duplicated. Decide whether the source of purchase truth is an order event/server integration rather than a fragile client callback. Mobile Checkout Kit v4 does not relay web pixel events, so do not make mobile analytics depend on this extension.

## Tests

Verify valid/invalid settings, missing scopes, no pixel instance, first visit/consent withdrawal, page/resource/cart/checkout events, destination outage, retries/deduplication, and blocked browser capabilities. Confirm events reach the intended test destination with the correct store/market and without unauthorized personal data. Rollback may require disabling/deleting the pixel instance in addition to reverting code.

## Related notes

[[03-Storefront/Analytics and Consent]] · [[08-Operations/Privacy and Data Lifecycle]] · [[05-Extensions/Extension Lifecycle]]

## Official sources

- [pixels](https://shopify.dev/docs/apps/build/marketing-analytics/pixels) · [[90-Sources/pixels]]
- [pixel-api](https://shopify.dev/docs/api/web-pixels-api) · [[90-Sources/pixel-api]]
- [pixel-create](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/webPixelCreate) · [[90-Sources/pixel-create]]
- [customer-privacy](https://shopify.dev/docs/api/customer-privacy) · [[90-Sources/customer-privacy]]
- [checkout-kit-lifecycle](https://shopify.dev/docs/storefronts/mobile/checkout-kit/monitor-checkout-lifecycle) · [[90-Sources/checkout-kit-lifecycle]]

## Repository evidence

- [apps/admin/extensions/analytics-pixel/shopify.extension.toml](../../apps/admin/extensions/analytics-pixel/shopify.extension.toml)
- [apps/admin/extensions/analytics-pixel/src/index.js](../../apps/admin/extensions/analytics-pixel/src/index.js)
