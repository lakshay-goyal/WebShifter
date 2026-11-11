// Generates kit/catalogue/events.json from the PRD §11.3–11.4 tables. Platform sources are recorded only where the
// PRD records them; everything else is "unknown" and tagged [U]. Run: node kit/scripts/build-catalogue.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'catalogue');
const SHV = '[V][SH-6][SH-11]', WCV = '[V][WC-3]', SEG = '[V][DT-24]';
const p = (availability, source, evidence) => ({ availability, source, evidence });
// name: [label, subject, class, default availability, platforms, extra]
const E = {
  'order.placed': ['An order is placed', 'order', 'transactional', 'unknown', { shopify: p('native', 'webhook orders/create; Flow "Order created"', SHV), woocommerce: p('native', 'order.created webhook [U]; AutomateWoo "Order Created"', WCV), segment: p('native', 'Order Completed', SEG) }, { notes: 'Native everywhere.' }],
  'order.paid': ['An order is paid', 'order', 'transactional', 'unknown', { shopify: p('native', 'webhook orders/paid', SHV), woocommerce: p('native', 'AutomateWoo "Order Paid"', WCV) }],
  'order.cancelled': ['An order is cancelled', 'order', 'transactional', 'unknown', {}],
  'payment.failed': ['A payment fails', 'payment', 'reminder', 'unknown', {}],
  'payment.succeeded': ['A payment succeeds', 'payment', 'transactional', 'unknown', {}],
  'fulfillment.shipped': ['An order is shipped', 'fulfillment', 'transactional', 'unknown', { shopify: p('native', 'webhook fulfillments/create; "Order fulfilled"', SHV), woocommerce: p('native', 'Order status "Completed"', WCV) }, { notes: 'WooCommerce core has no carrier events.' }],
  'fulfillment.out_for_delivery': ['An order is out for delivery', 'fulfillment', 'transactional', 'unknown', {}, { notes: 'Carrier events needed.' }],
  'fulfillment.delivered': ['An order is delivered', 'fulfillment', 'transactional', 'unknown', { shopify: p('native', 'webhook fulfillment_events/create', SHV), woocommerce: p('custom', 'Not native', WCV) }, { notes: 'Often needs a carrier integration.' }],
  'refund.created': ['A refund is issued', 'refund', 'transactional', 'unknown', { shopify: p('native', 'webhook refunds/create', SHV), woocommerce: p('native', '"Order Refunded"', WCV), segment: p('native', 'Order Refunded', SEG) }],
  'checkout.started': ['A checkout is started', 'checkout', 'lifecycle', 'unknown', { shopify: p('native', 'webhook checkouts/create', SHV), woocommerce: p('custom', 'Not native', WCV), segment: p('native', 'Checkout Started', SEG) }],
  'checkout.abandoned': ['A checkout is abandoned', 'checkout', 'abandonment', 'derivable', { shopify: p('native', 'Flow "Customer abandons checkout" (10 minutes after email capture)', SHV), woocommerce: p('native', 'AutomateWoo "Cart Abandoned"', WCV), segment: p('derivable', 'Derived', SEG) }, { derived: { from: 'checkout.started', absent: 'order.placed' }, notes: 'Derived event: absence of order.placed within a window.' }],
  'cart.created': ['A cart is created', 'cart', 'lifecycle', 'unknown', {}],
  'cart.abandoned': ['A cart is abandoned', 'cart', 'abandonment', 'derivable', { shopify: p('native', 'Messaging "Recover abandoned cart"', SHV), woocommerce: p('native', 'AutomateWoo "Cart Abandoned"', WCV), segment: p('derivable', 'Derived', SEG) }, { derived: { from: 'cart.created', absent: 'order.placed' }, notes: 'Derived.' }],
  'product.viewed': ['A product is viewed', 'product', 'abandonment', 'unknown', { shopify: p('native', 'Flow "Customer left online store without making a purchase"', SHV), woocommerce: p('custom', 'Not native', WCV), segment: p('native', 'Product Viewed', SEG) }, { notes: 'Needs identified tracking.' }],
  'customer.created': ['A customer account is created', 'customer', 'transactional', 'unknown', { shopify: p('native', 'webhook customers/create', SHV), woocommerce: p('native', '"Customer Account Created"', WCV) }],
  'customer.subscribed': ['A customer subscribes to marketing email', 'customer', 'lifecycle', 'unknown', { shopify: p('native', 'webhook customers_email_marketing_consent/update; Flow "Customer subscribed to email marketing"', SHV), woocommerce: p('unknown', 'Plugin-dependent', WCV) }],
  'customer.unsubscribed': ['A customer unsubscribes from marketing email', 'customer', 'lifecycle', 'unknown', {}],
  'customer.verification_requested': ['An email verification is requested', 'customer', 'transactional', 'unknown', {}, { notes: 'Platform must send or expose the token.' }],
  'customer.verified': ['An email address is verified', 'customer', 'transactional', 'unknown', {}],
  'customer.password_reset_requested': ['A password reset is requested', 'customer', 'transactional', 'unknown', {}, { notes: 'Platform must send or expose the token.' }],
  'customer.security_event': ['A security event occurs on the account', 'customer', 'transactional', 'unknown', {}],
  'customer.inactive': ['A customer has not ordered for a defined period', 'customer', 'reminder', 'derivable', {}, { derived: { from: 'order.placed', absent: 'order.placed' }, notes: 'Derived from order history.' }],
  'customer.unengaged': ['A subscriber has not engaged for a defined period', 'customer', 'reminder', 'derivable', {}, { derived: { from: 'customer.subscribed', absent: 'customer.engaged' }, notes: 'Derived from engagement data.' }],
  'customer.engaged': ['A subscriber opens or clicks an email', 'customer', 'lifecycle', 'unknown', {}],
  'customer.birthday': ['A customer birthday (date-based)', 'customer', 'date', 'derivable', {}, { notes: 'Date-based trigger; the date must have been collected with consent.' }],
  'review.submitted': ['A product review is submitted', 'order', 'lifecycle', 'unknown', {}],
  'inventory.back_in_stock': ['A product variant is back in stock', 'product', 'lifecycle', 'unknown', { shopify: p('native', 'Flow "Product variant back in stock"', SHV), woocommerce: p('unknown', 'Experimental in core', WCV) }],
  'price.dropped': ['A product price drops', 'product', 'lifecycle', 'unknown', {}, { notes: 'Needs a platform trigger or price feed.' }],
  'loyalty.tier_changed': ['A loyalty tier changes', 'customer', 'lifecycle', 'unknown', {}],
  'referral.completed': ['A referral is completed', 'customer', 'lifecycle', 'unknown', {}],
  'invoice.due_soon': ['An invoice is due soon', 'invoice', 'reminder', 'derivable', {}, { notes: 'Derived from invoice due date and a timer.' }],
  'invoice.due': ['An invoice is due', 'invoice', 'reminder', 'unknown', { shopify: p('native', 'Flow "Payment schedule is due"', SHV), woocommerce: p('custom', 'Not native', WCV) }, { notes: 'Shopify B2B.' }],
  'invoice.overdue': ['An invoice is overdue', 'invoice', 'reminder', 'derivable', {}, { notes: 'Derived from invoice due date and a timer.' }],
  'invoice.paid': ['An invoice is paid', 'invoice', 'transactional', 'unknown', {}],
  'b2b.account_requested': ['A company account is requested', 'company', 'transactional', 'unknown', { shopify: p('native', 'Company account request', SHV), woocommerce: p('unknown', 'Plugin-dependent', WCV) }],
  'b2b.account_approved': ['A company account is approved', 'company', 'transactional', 'unknown', {}],
  'b2b.quote_sent': ['A quote is sent', 'quote', 'reminder', 'unknown', {}],
  'b2b.quote_accepted': ['A quote is accepted', 'quote', 'transactional', 'unknown', {}],
  'b2b.quote_declined': ['A quote is declined', 'quote', 'transactional', 'unknown', {}],
  'b2b.quote_expired': ['A quote expires', 'quote', 'transactional', 'unknown', {}],
  'b2b.inquiry_received': ['A wholesale inquiry is received', 'inquiry', 'transactional', 'unknown', {}],
  'b2b.reply_received': ['A reply to an inquiry is received', 'inquiry', 'lifecycle', 'unknown', {}],
  'lead.captured': ['A lead is captured', 'lead', 'lifecycle', 'unknown', {}],
};
const events = {};
for (const [name, [label, subject, cls, def, platforms, extra = {}]] of Object.entries(E)) {
  events[name] = { label, subject, class: cls, requires_exit: cls === 'abandonment' || cls === 'reminder', default_availability: def, platforms, ...extra };
}
fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify({
  version: '1.0.0',
  description: 'Canonical event catalogue (PRD §11.4). Availability on a platform is events[name].platforms[platform].availability, else default_availability. "unknown" means the PRD records no source for that platform [U]: plan against it as custom and flag it. class abandonment|reminder ⇒ rule WF-07 requires an exit condition.',
  availability_classes: { native: 'the platform emits it and can trigger on it', derivable: 'computable from native events plus a timer', custom: 'the storefront must emit it', unknown: 'not established for this platform; treat as custom and flag for confirmation' },
  evidence: 'Shopify and Segment rows [V][SH-6][SH-11][DT-24]; WooCommerce rows [V][WC-3] except where marked [U].',
  events,
}, null, 2) + '\n');

fs.writeFileSync(path.join(OUT, 'capabilities.json'), JSON.stringify({
  version: '1.0.0',
  description: 'What each execution target handles (PRD §11.5, §11.6, §21.2). Values are copied from the PRD with their evidence tags; adapters in kit/adapters hold the per-target detail used by handoff.',
  step_vocabulary: ['wait', 'send_email', 'branch', 'exit'],
  targets: {
    shopify: { label: 'Shopify native (notifications, Messaging, Flow)', pattern: 'P1', transactional_email: 'yes', abandoned_checkout_sequence: 'yes (Messaging)', delays_and_conditions: 'Flow (max 90 days) [V][SH-8]', max_delay: 'P90D', stop_on_purchase: 'built into recovery automations', marketing_consent_state: 'yes', suppression: 'yes', one_click_unsubscribe_headers: 'yes for marketing email [U]', b2b_payment_reminders: 'yes (Flow)', workflow_api: 'no — admin only; .flow import through the UI [V][SH-9][SH-10]', template_language: 'shopify-liquid' },
    woocommerce: { label: 'WooCommerce core', pattern: 'P1', transactional_email: 'yes', abandoned_checkout_sequence: 'no', delays_and_conditions: 'no', max_delay: null, stop_on_purchase: 'not applicable', marketing_consent_state: 'plugin-dependent', suppression: 'depends on mailer', one_click_unsubscribe_headers: 'mailer-dependent', b2b_payment_reminders: 'no', workflow_api: 'no', template_language: 'woocommerce-php' },
    'woocommerce-automatewoo': { label: 'WooCommerce with AutomateWoo', pattern: 'P1', transactional_email: 'yes', abandoned_checkout_sequence: 'yes', delays_and_conditions: 'yes (workflow-level timing)', max_delay: null, stop_on_purchase: 'rules / clear queue', marketing_consent_state: 'opt-in mode', suppression: 'depends on mailer', one_click_unsubscribe_headers: 'mailer-dependent', b2b_payment_reminders: 'custom', workflow_api: 'no import documented [V][WC-6]', template_language: 'woocommerce-php' },
    klaviyo: { label: 'Klaviyo (ESP flow engine)', pattern: 'P2', transactional_email: 'usually via integration', abandoned_checkout_sequence: 'yes', delays_and_conditions: 'yes', max_delay: null, stop_on_purchase: 'filter or exit condition', marketing_consent_state: 'yes', suppression: 'yes', one_click_unsubscribe_headers: 'yes [U per vendor]', b2b_payment_reminders: 'custom events', workflow_api: 'POST /api/flows creates a draft (100 per day) [V][KL-5]', template_language: 'klaviyo-django' },
    'custom-storefront': { label: 'Custom or headless storefront with a delivery-only API', pattern: 'P3', transactional_email: 'storefront code', abandoned_checkout_sequence: 'needs P3 runtime', delays_and_conditions: 'needs P3 runtime', max_delay: null, stop_on_purchase: 'guard at send', marketing_consent_state: 'storefront database', suppression: 'provider suppression list plus storefront', one_click_unsubscribe_headers: 'sender must add them', b2b_payment_reminders: 'needs P3 runtime', workflow_api: 'none — needs a runtime (P3)', template_language: 'handlebars' },
    generic: { label: 'Generic (no adapter)', pattern: 'unknown', transactional_email: 'unknown', abandoned_checkout_sequence: 'unknown', delays_and_conditions: 'unknown', max_delay: null, stop_on_purchase: 'guard at send', marketing_consent_state: 'unknown', suppression: 'unknown', one_click_unsubscribe_headers: 'unknown', b2b_payment_reminders: 'unknown', workflow_api: 'unknown', template_language: 'neutral-liquid' },
  },
}, null, 2) + '\n');
console.log('catalogue written:', Object.keys(events).length, 'events');
