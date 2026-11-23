# WhatsApp connection decision and sources

Reviewed 2026-11-22.

This implementation follows the requested client-owned deployment model. Each client operates their own Meta app/account/registered Cloud API number and supplies credentials in their own dashboard. Credentials are encrypted locally and sent only to Meta from the server. No agency messaging gateway is introduced.

A shared SaaS onboarding service is a different product: Embedded Signup generates a code that must be exchanged server-side, and requires Meta partner/app-review configuration. The dashboard does not pretend to provide that flow. Existing personal or Business app numbers may require registration, migration or Meta's eligible coexistence onboarding; the plugin does not register/migrate numbers automatically.

Sources:
- [Meta token guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens): direct developers use system-user tokens; provider onboarding uses business integration tokens.
- [Meta Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview): partner onboarding, customer asset ownership and server-side code exchange.
- [Meta webhook endpoint](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint): public HTTPS, exact verification challenge, raw-body HMAC signature and retries.
- [Meta BSUID guide](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids): username support and recipient identifiers when a phone number is absent.
- [Meta account fields/edges](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/): account/phone relationship.
- [Meta account subscriptions](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/subscribed_apps/): subscribe the configured app.
- [Meta secure requests](https://developers.facebook.com/docs/graph-api/guides/secure-requests): server-side app-secret proof.
- [WhatsApp messaging policy](https://whatsappbusiness.com/policy/): service window, communication permission, opt-out and escalation.

Marketplace options were considered: [Wati's Shopify listing](https://apps.shopify.com/wati-abandonedcart-recovery) describes a managed shared-inbox/workflow service, and [NXT Cloud Chat](https://wordpress.org/plugins/nxt-cloud-chat/) describes a WordPress-native Cloud API integration. The owner explicitly requested reusable owned boilerplate integrations and a common agent-output contract, so no third-party app was installed or made a runtime dependency.

Platform references: [Shopify request authentication](https://shopify.dev/docs/apps/build/security/app-server/authenticate-every-request), [Shopify React Router admin guide](https://shopify.dev/docs/api/shopify-app-react-router/latest/guide-admin), [WordPress route permissions](https://developer.wordpress.org/rest-api/extending-the-rest-api/adding-custom-endpoints/), [WordPress module scripts](https://developer.wordpress.org/reference/functions/wp_enqueue_script_module/).
