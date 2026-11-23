# Email automation verification — 2026-11-21

Implemented locally for reusable future client builds. No existing client checkout, Shopify installation, production database or sending service was changed. No email was sent.

- 24 Shopify package/queue tests passed, including real temporary SQLite migrations, duplicate/concurrent execution, consent withdrawal, purchase cancellation, replay protection, stale package rejection, retries and private export.
- Admin TypeScript check and production build passed. Storefront TypeScript plus Hydrogen GraphQL check and production build passed.
- Shopify Admin customer/consent/order lookup and Customer Account identity query passed the Shopify toolkit's versioned `2026-10` validators. The toolkit Hydrogen component validator could not load its own TypeScript dependency; installed SDK type/GraphQL checks and builds supplied local validation instead.
- A representative canonical checkout workflow passed the email agent's schema check and both application importers. Its synthetic fixture is in `tests/email-automation/fixtures/canonical-package`; it is not a client release.
- The actual admin component was rendered with simulated loader state for desktop/mobile preview inspection. Buttons/labels were present, and the 390px preview had no horizontal page overflow. [Desktop preview](evidence/email-automation-desktop.png) and [mobile preview](evidence/email-automation-mobile.png) use lightweight preview styling; they do not certify the live Shopify shell or owner authentication.
- WordPress's companion importer/runtime passed 14 boundary-double checks and module/registry/PHP syntax validation. Real WooCommerce checkout, WordPress cron and SMTP acceptance are still per-client verification.

Current v1 limitations are deliberate and enforced: linear sequences and scalar templates; configurable recovery inactivity threshold; no send windows or frequency caps; custom Shopify creation/subscription/order events and nonstandard checkout/native/theme surfaces require authenticated adapters. A client launch additionally requires isolated credentials and storage, proper customer-data access, verified sending domain, reliable scheduler, actual opt-in/unsubscribe behavior, real checkout cancellation, and mailbox delivery/rendering tests. See [integration guide](email-automation.md) and [runtime profile](email-runtime-profile.md).
