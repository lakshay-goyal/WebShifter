// Writes the frozen fixture package kit/test/fixtures/package/ (store id: northwind-coffee).
// Tracks build and test against these files. Regenerate only when a schema changes: node kit/scripts/build-fixture.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { wcagContrast } from 'culori';
import { renderTheme } from '../lib/theme.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'test', 'fixtures', 'package');
const put = (rel, data) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2) + '\n'); };
const SITE = 'https://example-store.test';
const brief = { type: 'brief' };
const up = (value) => ({ value, status: 'user_provided', source: brief });

// ── business-profile.json ──
put('business-profile.json', {
  schema: 'urn:emailkit:business-profile', schema_version: '1-0-0', store_id: 'northwind-coffee', website_url: `${SITE}/`,
  identity: {
    business_name: { value: 'Northwind Coffee', status: 'verified', source: { type: 'website', url: `${SITE}/`, evidence: 'JSON-LD Organization.name: Northwind Coffee' } },
    description: { value: 'Small-batch roaster selling beans and brewing equipment.', status: 'inferred', source: { type: 'website', url: `${SITE}/pages/about` } },
  },
  business_model: up('b2c'),
  platform: { commerce: { value: 'shopify', status: 'verified', source: { type: 'website', url: `${SITE}/`, evidence: 'Shopify.theme object present' } }, email: up('klaviyo') },
  markets: up(['US', 'CA']), languages: up(['en']), currency: up('USD'),
  consent: { model: up('single_opt_in'), notes: up('Checkbox at checkout, unticked by default.') },
  sender: { from_name: up('Northwind Coffee'), from_address: up('hello@example-store.test'), reply_to: up('support@example-store.test'), postal_address: up('Northwind Coffee, 100 Roastery Lane, Portland, OR 97201, USA') },
  voice: up({ traits: ['warm', 'plain-spoken'], avoid: ['hype', 'exclamation marks'] }),
  design_direction: up('match the website'),
  business_calendar: { timezone: 'America/Los_Angeles', working_days: ['mon', 'tue', 'wed', 'thu', 'fri'] },
  link_domains: ['example-store.test'],
  facts: [
    { id: 'fact_returns_window', category: 'returns_policy', value: 'Returns accepted within 30 days of delivery for unopened items.', status: 'verified',
      source: { type: 'website', url: `${SITE}/policies/refund-policy`, evidence: 'We accept returns of unopened items within 30 days of delivery.', captured_at: '2026-11-11T09:30:00Z' } },
    { id: 'fact_returns_policy_url', category: 'policy_url', value: 'Returns policy page', url: `${SITE}/policies/refund-policy`, status: 'verified',
      source: { type: 'website', url: `${SITE}/policies/refund-policy`, evidence: 'Refund policy', captured_at: '2026-11-11T09:30:00Z' } },
    { id: 'fact_support_email', category: 'support_email', value: 'support@example-store.test', status: 'user_provided', source: brief },
    { id: 'fact_shipping_time', category: 'shipping_time', value: null, status: 'needs_confirmation', note: 'Not stated on the site; not supplied in the brief.' },
  ],
  requirements: { requested_scenarios: [], excluded_scenarios: ['browse_abandonment'] },
});

// ── site snapshot (minimal; Track A produces full ones from the fixture store) ──
put('site/pages/refund-policy.txt', 'Refund policy\n\nWe accept returns of unopened items within 30 days of delivery. To start a return, contact us.\n');
put('site/site-snapshot.json', {
  schema: 'urn:emailkit:site-snapshot', schema_version: '1-0-0', store_id: 'northwind-coffee', url: `${SITE}/`, captured_at: '2026-11-11T09:30:00Z',
  capture_mode: 'automated', toolkit_version: '1.0.0', user_agent: 'Mozilla/5.0 (compatible; email-kit snapshot)',
  pages: [
    { url: `${SITE}/`, path: '/', kind: 'home', status: 200, title: 'Northwind Coffee', lang: 'en', text_file: null, screens: { desktop: null, mobile: null, elements: {} } },
    { url: `${SITE}/policies/refund-policy`, path: '/policies/refund-policy', kind: 'returns', status: 200, title: 'Refund policy', lang: 'en', text_file: 'site/pages/refund-policy.txt', screens: { desktop: null, mobile: null, elements: {} } },
  ],
  custom_properties: [{ name: '--color-button', value: '30, 58, 138', scope: ':root', page: '/' }],
  roles: [
    { role: 'primary_button', page: '/products/sample', width: 1280, selector: 'button.product-form__submit', count: 1, styles: { color: 'rgb(255, 255, 255)', 'background-color': 'rgb(30, 58, 138)', 'font-family': 'Inter, sans-serif', 'font-size': '16px', 'font-weight': '600', 'border-radius': '6px', padding: '14px 28px' } },
    { role: 'body_text', page: '/', width: 1280, selector: 'body', count: 1, styles: { color: 'rgb(31, 41, 55)', 'background-color': 'rgb(255, 255, 255)', 'font-family': 'Inter, sans-serif', 'font-size': '16px', 'line-height': '24px' } },
    { role: 'h1', page: '/', width: 1280, selector: 'h1', count: 1, styles: { color: 'rgb(17, 24, 39)', 'font-family': 'Fraunces, serif', 'font-size': '40px', 'font-weight': '600' } },
  ],
  fonts: [{ family: 'Fraunces', weight: '600', style: 'normal', status: 'loaded', source: 'https://fonts.gstatic.com/s/fraunces/v1/fraunces.woff2', provider: 'google' }, { family: 'Inter', weight: '400', style: 'normal', status: 'loaded', source: 'https://fonts.gstatic.com/s/inter/v1/inter.woff2', provider: 'google' }],
  logo_candidates: [{ kind: 'header_img', src: `${SITE}/cdn/logo.png`, file: 'site/assets/logo.png', width: 240, height: 64, format: 'png', alt: 'Northwind Coffee' }],
  structured_data: [{ '@context': 'https://schema.org', '@type': 'Organization', name: 'Northwind Coffee', url: `${SITE}/`, logo: `${SITE}/cdn/logo.png` }],
  meta: { lang: 'en', title: 'Northwind Coffee', description: 'Small-batch coffee, roasted to order.', theme_color: null },
  signals: { generator: null, globals: ['Shopify', 'Shopify.theme'], script_hosts: ['cdn.shopify.com'] },
  platform: { value: 'shopify', confidence: 'high', signals_used: ['window.Shopify.theme present', 'scripts from cdn.shopify.com'] },
  facts: [{ category: 'returns_policy', value: 'We accept returns of unopened items within 30 days of delivery.', url: `${SITE}/policies/refund-policy`, evidence: 'We accept returns of unopened items within 30 days of delivery.', page_text_file: 'site/pages/refund-policy.txt' }],
  robots: { fetched: true, disallowed: ['/cart'], skipped: [`${SITE}/cart`] },
  capture_gaps: [{ url: `${SITE}/cart`, reason: 'Disallowed by robots.txt' }, { url: `${SITE}/`, reason: 'Fixture: home page recorded at 1280 px only; no 390 px styles or screenshots' }],
  log: [{ url: `${SITE}/`, action: 'fetched' }, { url: `${SITE}/policies/refund-policy`, action: 'fetched' }, { url: `${SITE}/cart`, action: 'skipped_robots' }],
});

// ── logo PNG (240×64, solid brand colour) ──
{
  const w = 240, h = 64, row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) row.set([0x1e, 0x3a, 0x8a], 1 + x * 3);
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  put('site/assets/logo.png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)), { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

// ── design tokens ──
const bext = (source, confidence, extra = {}) => ({ $extensions: { 'dev.emailkit': { source, confidence, ...extra } } });
const bcolor = (hex, ...e) => ({ $type: 'color', $value: { colorSpace: 'srgb', components: [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)), hex }, ...bext(...e) });
const bdim = (value, unit, ...e) => ({ $type: 'dimension', $value: { value, unit }, ...bext(...e) });
put('design/brand.tokens.json', {
  $description: 'Brand tokens for Northwind Coffee (fixture).',
  $extensions: { 'dev.emailkit': { schema: 'urn:emailkit:brand-tokens', schema_version: '1-0-0' } },
  color: {
    surface: { page: bcolor('#ffffff', 'computed', 'medium', { selector: 'body', page: '/' }) },
    text: { body: bcolor('#1f2937', 'computed', 'medium', { selector: 'body', page: '/' }), heading: bcolor('#111827', 'computed', 'medium', { selector: 'h1', page: '/' }) },
    action: { primary: bcolor('#1e3a8a', 'computed', 'high', { selector: 'button.product-form__submit', page: '/products/sample', corroborated_by: ['--color-button'] }) },
  },
  font: {
    heading: { $type: 'fontFamily', $value: ['Fraunces', 'serif'], ...bext('computed', 'high', { selector: 'h1', page: '/' }) },
    body: { $type: 'fontFamily', $value: ['Inter', 'sans-serif'], ...bext('computed', 'high', { selector: 'body', page: '/' }) },
  },
  size: { body: bdim(1, 'rem', 'computed', 'medium', { selector: 'body', page: '/' }), h1: bdim(2.5, 'rem', 'computed', 'medium', { selector: 'h1', page: '/' }) },
  radius: { button: bdim(6, 'px', 'computed', 'medium', { selector: 'button.product-form__submit', page: '/products/sample' }) },
  lineHeight: { body: { $type: 'number', $value: 1.5, ...bext('computed', 'medium', { selector: 'body', page: '/' }) } },
  button: {
    weight: { $type: 'fontWeight', $value: 600, ...bext('computed', 'medium', { selector: 'button.product-form__submit', page: '/products/sample' }) },
    padding: { $type: 'string', $value: '14px 28px', ...bext('computed', 'medium', { selector: 'button.product-form__submit', page: '/products/sample' }) },
  },
  logo: { primary: { $type: 'string', $value: 'site/assets/logo.png', ...bext('computed', 'medium', { selector: 'header img', page: '/' }) } },
});

const tr = (derived_from, transform, confidence = 'high', extra = {}) => ({ $extensions: { 'dev.emailkit': { derived_from, transform, confidence, ...extra } } });
const col = (hex, from, transform = 'rgb → hex', conf, extra) => ({ $type: 'color', $value: hex, ...tr(from, transform, conf ?? (from ? 'high' : 'default'), extra) });
const dpx = (value, from = null, transform, conf) => ({ $type: 'dimension', $value: { value, unit: 'px' }, ...tr(from, transform ?? (from ? 'kept as px' : 'default value'), conf ?? (from ? 'medium' : 'default')) });
const sv = (type, value, from = null, transform = 'default value', conf = 'default') => ({ $type: type, $value: value, ...tr(from, transform, conf) });
const contrast = (against, required = 4.5) => ({ contrast: { against, ratio: 0, required } });
const emailTokens = {
  $description: 'Email-safe tokens for Northwind Coffee (fixture).',
  $extensions: { 'dev.emailkit': { schema: 'urn:emailkit:email-tokens', schema_version: '1-0-0' } },
  color: {
    surface: { page: col('#f3f4f6', null, 'default neutral page background'), content: col('#ffffff', 'color.surface.page'), footer: col('#f3f4f6', null, 'default neutral footer background') },
    text: {
      body: col('#1f2937', 'color.text.body', 'rgb → hex', 'medium', contrast('color.surface.content')),
      heading: col('#111827', 'color.text.heading', 'rgb → hex', 'medium', contrast('color.surface.content')),
      muted: col('#6b7280', null, 'default muted text', 'default', contrast('color.surface.content')),
      footer: col('#4b5563', null, 'default footer text', 'default', contrast('color.surface.footer')),
      link: col('#1e3a8a', 'color.action.primary', 'rgb → hex; reused for links', 'high', contrast('color.surface.content')),
    },
    action: {
      primary: { fill: col('#1e3a8a', 'color.action.primary'), text: col('#ffffff', null, 'white text chosen for contrast on the brand fill', 'default', contrast('color.action.primary.fill')) },
      secondary: { text: col('#1e3a8a', 'color.action.primary', 'rgb → hex', 'high', contrast('color.surface.content')), border: col('#1e3a8a', 'color.action.primary') },
    },
    accent: { default: col('#1e3a8a', 'color.action.primary') },
    border: { default: col('#e5e7eb', null, 'default border') },
    dark: {
      surface: { page: col('#111827', null, 'derived dark palette: near-black page'), content: col('#1f2937', null, 'derived dark palette: raised surface'), footer: col('#111827', null, 'derived dark palette') },
      text: {
        body: col('#e5e7eb', null, 'derived dark palette', 'default', contrast('color.dark.surface.content')),
        heading: col('#f9fafb', null, 'derived dark palette', 'default', contrast('color.dark.surface.content')),
        muted: col('#9ca3af', null, 'derived dark palette', 'default', contrast('color.dark.surface.content')),
        footer: col('#9ca3af', null, 'derived dark palette', 'default', contrast('color.dark.surface.footer')),
        link: col('#93c5fd', 'color.action.primary', 'lightened for dark surfaces', 'medium', contrast('color.dark.surface.content')),
      },
      action: { primary: { fill: col('#2563eb', 'color.action.primary', 'lightened for dark surfaces', 'medium'), text: col('#ffffff', null, 'white text on dark-mode fill', 'default', contrast('color.dark.action.primary.fill')) } },
      border: { default: col('#374151', null, 'derived dark palette') },
    },
  },
  font: {
    heading: { $type: 'fontFamily', $value: ['Fraunces', 'Georgia', 'Times New Roman', 'serif'], ...tr('font.heading', 'web font kept first; transitional serif system stack appended', 'high') },
    body: { $type: 'fontFamily', $value: ['Inter', 'Helvetica Neue', 'Helvetica', 'Arial', 'sans-serif'], ...tr('font.body', 'web font kept first; grotesque sans system stack appended', 'high') },
  },
  size: { h1: dpx(28, 'size.h1', 'rem → px (40); capped for email'), h2: dpx(22), h3: dpx(18), body: dpx(16, 'size.body', 'rem → px'), small: dpx(13) },
  weight: { heading: sv('fontWeight', 600, 'font.heading', 'computed weight kept', 'medium'), body: sv('fontWeight', 400), bold: sv('fontWeight', 600), button: sv('fontWeight', 600, 'button.weight', 'computed weight kept', 'medium') },
  lineHeight: { heading: dpx(34, null, 'ratio 1.2 → px'), body: dpx(24, 'lineHeight.body', 'ratio 1.5 → px') },
  radius: { button: dpx(6, 'radius.button', 'kept; square in Outlook on Windows'), card: dpx(8), image: dpx(4) },
  space: { xs: dpx(4), sm: dpx(8), md: dpx(16), lg: dpx(24), xl: dpx(32) },
  border: { width: dpx(1) },
  button: { paddingY: dpx(14, 'button.padding', 'kept; snapped to 2 px'), paddingX: dpx(28, 'button.padding', 'kept; snapped to 4 px'), textTransform: sv('string', 'none'), letterSpacing: dpx(0) },
  logo: {
    src: sv('string', `${SITE}/cdn/logo.png`, 'logo.primary', 'hosted URL from the site header', 'medium'), file: sv('string', 'site/assets/logo.png', 'logo.primary', 'saved raster file', 'medium'),
    width: dpx(120, 'logo.primary', 'display width = half of the 240 px source (2×)'), height: dpx(32, 'logo.primary', 'display height = half of the 64 px source (2×)'),
    alt: sv('string', 'Northwind Coffee', 'logo.primary', 'business name'), needsHosting: sv('boolean', false), darkSafe: sv('boolean', true, 'logo.primary', 'opaque background; survives inversion', 'medium'),
  },
  layout: { contentWidth: dpx(600, null, 'email content width'), textAlign: sv('string', 'left'), headerAlign: sv('string', 'left'), buttonAlign: sv('string', 'left'), buttonWidth: sv('string', 'auto'), heroPattern: sv('string', 'none') },
};
// Fill in real WCAG ratios (computed, never estimated) and fail loudly if a fixture pair is below its threshold.
(function fill(node) {
  for (const v of Object.values(node)) {
    if (!v || typeof v !== 'object') continue;
    const c = v.$extensions?.['dev.emailkit']?.contrast;
    if (c) {
      const bg = c.against.split('.').reduce((o, k) => o[k], emailTokens).$value;
      c.ratio = Math.round(wcagContrast(v.$value, bg) * 100) / 100;
      if (c.ratio < c.required) throw new Error(`Fixture contrast too low: ${v.$value} on ${bg} = ${c.ratio}`);
    }
    if (!('$value' in v)) fill(v);
  }
})(emailTokens);
put('design/email.tokens.json', emailTokens);
put('design/theme.mjml', renderTheme(emailTokens));

// ── plan ──
const NOT_IN_SCOPE = 'Not selected for the fixture package.';
const b2c = ['email_verification', 'password_reset', 'security_alert', 'account_created', 'welcome_series', 'payment_failed', 'shipping_updates', 'refund_confirmation', 'order_cancelled', 'abandoned_cart', 'post_purchase_thanks', 'review_request', 'cross_sell', 'replenishment', 'winback', 'back_in_stock', 'price_drop', 'loyalty_referral', 'birthday', 'sunset'];
const b2b = ['b2b_account_request_received', 'b2b_account_approved', 'b2b_quote_followup', 'b2b_wholesale_inquiry', 'b2b_payment_reminder', 'b2b_reorder_reminder', 'b2b_lead_nurture'];
const ci = (fn, action, urgency, position) => ({ function: fn, sender_persona: 'brand', desired_action: action, urgency, module_count: 1, has_offer: false, sequence_position: position });
put('plan/email-plan.json', {
  schema: 'urn:emailkit:email-plan', schema_version: '1-0-0', store_id: 'northwind-coffee', scenario_library_version: '1.0.0',
  business_model: 'b2c', platform: { commerce: 'shopify', email: 'klaviyo' }, markets: ['US', 'CA'], languages: ['en'],
  scenarios: {
    order_confirmation: { decision: 'included', reason: 'Baseline transactional email; order.placed is native on the platform.', workflow_ids: ['wf_order_confirmation'] },
    abandoned_checkout: { decision: 'included', reason: 'Email is captured at checkout; consent basis recorded per market.', workflow_ids: ['wf_abandoned_checkout'] },
    browse_abandonment: { decision: 'excluded', reason: 'Operator exclusion.' },
    ...Object.fromEntries(b2c.map((s) => [s, { decision: 'excluded', reason: NOT_IN_SCOPE }])),
    ...Object.fromEntries(b2b.map((s) => [s, { decision: 'excluded', reason: 'Business model is B2C.' }])),
  },
  workflows: {
    wf_order_confirmation: {
      scenario: 'order_confirmation', name: 'Order confirmation', legal_class: 'transactional', trigger_event: 'order.placed', availability: 'native',
      consent_by_market: { US: { basis: 'not_required', evidence: 'LG-1', review_required: false }, CA: { basis: 'not_required', evidence: 'LG-5, LG-6', review_required: false, note: 'Exempt from consent, but identification and unsubscribe are still required.' } },
      email_ids: ['em_order_confirmation_1'], timings: [], footer_requirements: ['sender_identity', 'postal_address', 'unsubscribe_link'],
    },
    wf_abandoned_checkout: {
      scenario: 'abandoned_checkout', name: 'Abandoned checkout recovery', legal_class: 'commercial', trigger_event: 'checkout.abandoned', availability: 'native',
      consent_by_market: { US: { basis: 'opt_out_regime', evidence: 'LG-1', review_required: false }, CA: { basis: 'express_opt_in', evidence: 'LG-5', review_required: true, note: 'Abandoned checkout for Canada is flagged for legal review.' } },
      email_ids: ['em_abandoned_checkout_1', 'em_abandoned_checkout_2'],
      timings: [
        { id: 'wait_1', description: 'Delay before the first reminder', value: 'PT1H', basis: 'vendor_recommendation', evidence: 'KL-2', confirmed: true },
        { id: 'wait_2', description: 'Delay before the second reminder', value: 'P1D', basis: 'vendor_recommendation', evidence: 'KL-2', confirmed: true },
      ],
      footer_requirements: ['sender_identity', 'postal_address', 'unsubscribe_link', 'preferences_link'],
    },
  },
  emails: {
    em_order_confirmation_1: { workflow_id: 'wf_order_confirmation', purpose: 'Confirm the order and show what was bought.', legal_class: 'transactional', legal_test_applied: 2,
      classification_inputs: ci('order_status', 'view_order', 'low', 1), presentation_tier: 'T1', tier_rule_applied: 2, languages: ['en'], motion: 'none' },
    em_abandoned_checkout_1: { workflow_id: 'wf_abandoned_checkout', purpose: 'Remind the shopper what they left and give a direct way back.', legal_class: 'commercial', legal_test_applied: 4,
      classification_inputs: ci('recovery', 'return_to_checkout', 'medium', 1), presentation_tier: 'T2', tier_rule_applied: 5, languages: ['en'], motion: 'none' },
    em_abandoned_checkout_2: { workflow_id: 'wf_abandoned_checkout', purpose: 'A second, shorter reminder that answers a common hesitation about returns.', legal_class: 'commercial', legal_test_applied: 4,
      classification_inputs: ci('recovery', 'return_to_checkout', 'medium', 2), presentation_tier: 'T2', tier_rule_applied: 5, languages: ['en'], motion: 'none' },
  },
  operator_supplies: [], assumptions: [],
  compliance_flags: [{ workflow_id: 'wf_abandoned_checkout', market: 'CA', reason: 'Express opt-in required; flagged for legal review.' }],
});

// ── workflows ──
const storeVars = [
  { path: 'store.name', type: 'string', required: true, source: 'store', pii: 'none', context: ['html_text', 'subject'], example: 'Northwind Coffee' },
  { path: 'store.postal_address', type: 'string', required: true, source: 'store', pii: 'none', context: ['html_text'], example: 'Northwind Coffee, 100 Roastery Lane, Portland, OR 97201, USA' },
  { path: 'unsubscribe_url', type: 'url', required: true, source: 'computed', pii: 'personal', context: ['url'], example: `${SITE}/unsubscribe?t=abc` },
];
const firstName = { path: 'customer.first_name', type: 'string', required: false, fallback: 'there', source: 'customer_profile', pii: 'personal', context: ['html_text', 'subject'], example: 'Sam' };
const lineItems = (p) => ({ path: p, type: 'array', required: true, source: 'event', pii: 'none', context: ['html_text'], items: [
  { path: 'title', type: 'string', example: 'House Blend 340 g' }, { path: 'image_url', type: 'url', example: `${SITE}/cdn/blend.png` },
  { path: 'price', type: 'money', example: 14.5 }, { path: 'quantity', type: 'number', example: 1 } ] });
const errorHandling = (key) => ({ missing_required_variable: 'skip_send_and_exit', send_failure: { retry: { max_attempts: 3, backoff: 'exponential', initial: 'PT1M' }, then: 'exit' }, late_wake: { max_lateness: 'PT6H', then: 'skip_send' }, idempotency_key: `{workflow_id}:{step_id}:{${key}}` });
put('workflows/wf_abandoned_checkout.workflow.json', {
  schema: 'urn:emailkit:workflow', schema_version: '1-0-0', workflow_id: 'wf_abandoned_checkout', revision: 1, name: 'Abandoned checkout recovery', scenario: 'abandoned_checkout', status: 'draft',
  objective: 'Recover checkouts where the shopper entered an email address but did not complete the order.', legal_class: 'commercial',
  audience: { business_model: 'b2c', segment: { all: [{ fact: 'checkout.email', op: 'exists' }] } },
  consent: { by_market: [{ market: 'US', basis: 'opt_out_regime', evidence: 'LG-1' }, { market: 'CA', basis: 'express_opt_in', evidence: 'LG-5', review_required: true }], unsubscribe: 'required', footer_requirements: ['sender_identity', 'postal_address', 'unsubscribe_link', 'preferences_link'] },
  trigger: { event: 'checkout.abandoned', subject: 'checkout', availability: 'native', derivation: { from: 'checkout.started', absent: 'order.placed', window: 'PT1H' } },
  entry: { filter: { all: [{ fact: 'checkout.line_items_count', op: 'gt', value: 0 }, { fact: 'checkout.total_price', op: 'gt', value: 0 }] }, dedupe_key: 'checkout.id', reentry: { policy: 'after_interval', min_interval: 'P7D', scope: 'customer' } },
  guard: { all: [{ fact: 'consent.marketing_email', op: 'eq', value: true }, { fact: 'recipient.suppressed', op: 'eq', value: false }] },
  exit_conditions: [
    { id: 'order_placed', description: 'Shopper completed an order.', when: { event_occurred: { event: 'order.placed', since: 'trigger_time', match: { 'customer.email': '$checkout.email' } } }, outcome: 'converted' },
    { id: 'items_unavailable', description: 'All items in the checkout are out of stock.', when: { fact: 'checkout.all_items_unavailable', op: 'eq', value: true }, outcome: 'cancelled' },
  ],
  suppression: { states: ['unsubscribed', 'bounced', 'complained'] },
  frequency: { respect_global_cap: true, min_gap_between_marketing_emails: 'PT16H' },
  send_window: { timezone: 'recipient', fallback_timezone: 'America/New_York', allowed: [{ days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], from: '08:00', to: '21:00' }] },
  max_duration: 'P3D', start_at: 'wait_1',
  steps: [
    { id: 'wait_1', type: 'wait', duration: 'PT1H', next: 'send_1', timing_source: { kind: 'vendor_recommendation', evidence: 'KL-2', confirmed: true } },
    { id: 'send_1', type: 'send_email', email_id: 'em_abandoned_checkout_1', next: 'wait_2' },
    { id: 'wait_2', type: 'wait', duration: 'P1D', next: 'send_2', timing_source: { kind: 'vendor_recommendation', evidence: 'KL-2', confirmed: true } },
    { id: 'send_2', type: 'send_email', email_id: 'em_abandoned_checkout_2', next: 'end' },
    { id: 'end', type: 'exit', outcome: 'completed' },
  ],
  sequence_summary: [{ step: 'send_1', email_id: 'em_abandoned_checkout_1', position: 1, of: 2 }, { step: 'send_2', email_id: 'em_abandoned_checkout_2', position: 2, of: 2 }],
  variables: [
    firstName,
    { path: 'checkout.id', type: 'string', required: true, source: 'event', pii: 'none', context: [], example: 'chk_1001' },
    { path: 'checkout.email', type: 'string', required: true, source: 'event', pii: 'personal', context: [], example: 'sam@example.test' },
    { path: 'checkout.recovery_url', type: 'url', required: true, source: 'event', pii: 'personal', context: ['url'], example: `${SITE}/checkouts/abc/recover` },
    lineItems('checkout.line_items'),
    { path: 'checkout.line_items_count', type: 'number', required: true, source: 'event', pii: 'none', context: [], example: 1 },
    { path: 'checkout.total_price', type: 'money', required: true, source: 'event', pii: 'none', context: ['html_text'], example: 14.5 },
    { path: 'checkout.all_items_unavailable', type: 'boolean', required: false, source: 'computed', pii: 'none', context: [], example: false },
    { path: 'customer.email', type: 'string', required: true, source: 'customer_profile', pii: 'personal', context: [], example: 'sam@example.test' },
    ...storeVars,
    { path: 'preferences_url', type: 'url', required: true, source: 'computed', pii: 'personal', context: ['url'], example: `${SITE}/preferences?t=abc` },
  ],
  integration: { required_events: ['checkout.started', 'order.placed'], required_capabilities: ['delay', 'event_based_exit', 'marketing_consent_state'], notes: 'Recovery URL must be supplied by the commerce platform.' },
  error_handling: errorHandling('checkout.id'),
  expected_outcome: { primary_metric: 'recovered_orders', definition: 'Orders placed by the same email within 7 days of entry.' },
  provenance: { scenario_library_version: '1.0.0', generated_by: 'email-workflow-generator@1.0.0' },
});
put('workflows/wf_order_confirmation.workflow.json', {
  schema: 'urn:emailkit:workflow', schema_version: '1-0-0', workflow_id: 'wf_order_confirmation', revision: 1, name: 'Order confirmation', scenario: 'order_confirmation', status: 'draft',
  objective: 'Confirm that the order was received and show what was bought.', legal_class: 'transactional',
  audience: { business_model: 'b2c' },
  consent: { by_market: [{ market: 'US', basis: 'not_required', evidence: 'LG-1' }, { market: 'CA', basis: 'not_required', evidence: 'LG-5, LG-6', note: 'Identification and unsubscribe still required.' }], unsubscribe: 'required', footer_requirements: ['sender_identity', 'postal_address', 'unsubscribe_link'] },
  trigger: { event: 'order.placed', subject: 'order', availability: 'native' },
  entry: { dedupe_key: 'order.id', reentry: { policy: 'always', scope: 'subject' } },
  guard: { all: [{ fact: 'recipient.suppressed', op: 'eq', value: false }] },
  exit_conditions: [],
  suppression: { states: ['bounced'], note: 'Transactional: marketing unsubscribes do not suppress this email.' },
  start_at: 'send_1',
  steps: [{ id: 'send_1', type: 'send_email', email_id: 'em_order_confirmation_1', next: 'end' }, { id: 'end', type: 'exit', outcome: 'completed' }],
  sequence_summary: [{ step: 'send_1', email_id: 'em_order_confirmation_1', position: 1, of: 1 }],
  variables: [
    firstName,
    { path: 'order.id', type: 'string', required: true, source: 'event', pii: 'none', context: [], example: 'ord_5001' },
    { path: 'order.number', type: 'string', required: true, source: 'event', pii: 'none', context: ['html_text', 'subject'], example: '#1042' },
    { path: 'order.status_url', type: 'url', required: true, source: 'event', pii: 'personal', context: ['url'], example: `${SITE}/orders/abc/status` },
    lineItems('order.line_items'),
    { path: 'order.total_price', type: 'money', required: true, source: 'event', pii: 'none', context: ['html_text'], example: 29 },
    ...storeVars,
  ],
  integration: { required_events: ['order.placed'], required_capabilities: ['transactional_send'] },
  error_handling: errorHandling('order.id'),
  expected_outcome: { primary_metric: 'delivered_confirmations', definition: 'Share of placed orders for which the confirmation was delivered.' },
  provenance: { scenario_library_version: '1.0.0', generated_by: 'email-workflow-generator@1.0.0' },
});

// ── content ──
const greet = 'Hi {{ customer.first_name | default: "there" }}';
const footerTxt = '{{ store.name }}\n{{ store.postal_address }}\nUnsubscribe: {{ unsubscribe_url | url }}';
const content = (email_id, rest) => put(`content/${email_id}.en.content.json`, { schema: 'urn:emailkit:email-content', schema_version: '1-0-0', email_id, lang: 'en', dir: 'ltr', ...rest });
content('em_order_confirmation_1', {
  subject: 'Order {{ order.number }} confirmed', preview_text: 'A summary of what you ordered and a link to its status.', timing_sensitive: false,
  blocks: [
    { type: 'heading', text: 'Thanks for your order', level: 1 },
    { type: 'paragraph', text: `${greet}, we have received order {{ order.number }}.` },
    { type: 'key_value', rows: [{ label: 'Order number', value: '{{ order.number }}' }, { label: 'Total', value: '{{ order.total_price | money }}' }] },
    { type: 'line_items', source: 'order.line_items', limit: 5, columns: ['image', 'title', 'quantity', 'price'] },
    { type: 'button', label: 'View your order', href: '{{ order.status_url | url }}', variant: 'primary' },
  ],
  footer: { elements: ['sender_identity', 'postal_address', 'unsubscribe_link'] },
  plain_text: `${greet},\n\nWe have received order {{ order.number }}.\n\nTotal: {{ order.total_price | money }}\n\n{% for item in order.line_items limit: 5 %}- {{ item.title }} x {{ item.quantity }}\n{% endfor %}\nView your order: {{ order.status_url | url }}\n\n${footerTxt}`,
  variables_used: ['customer.first_name', 'order.number', 'order.total_price', 'order.line_items', 'order.status_url', 'store.name', 'store.postal_address', 'unsubscribe_url'],
});
content('em_abandoned_checkout_1', {
  subject: 'Your coffee is still in the basket', preview_text: 'Pick up where you left off — your items are saved.', timing_sensitive: false,
  blocks: [
    { type: 'heading', text: 'Still thinking it over?', level: 1 },
    { type: 'paragraph', text: `${greet}, the items below are saved for you.` },
    { type: 'line_items', source: 'checkout.line_items', limit: 5 },
    { type: 'button', label: 'Return to checkout', href: '{{ checkout.recovery_url | url }}' },
    { type: 'paragraph', text: 'Unopened items can be returned within 30 days of delivery.', claims: [{ fact_id: 'fact_returns_window' }] },
  ],
  footer: { elements: ['sender_identity', 'postal_address', 'unsubscribe_link', 'preferences_link'] },
  plain_text: `${greet},\n\nThe items in your basket are saved for you.\n\n{% for item in checkout.line_items limit: 5 %}- {{ item.title }} x {{ item.quantity }}\n{% endfor %}\nReturn to checkout: {{ checkout.recovery_url | url }}\n\nUnopened items can be returned within 30 days of delivery.\n\n${footerTxt}\nEmail preferences: {{ preferences_url | url }}`,
  variables_used: ['customer.first_name', 'checkout.line_items', 'checkout.recovery_url', 'store.name', 'store.postal_address', 'unsubscribe_url', 'preferences_url'],
});
content('em_abandoned_checkout_2', {
  subject: 'Your basket is waiting', preview_text: 'Your items are still saved, and returns are simple.', timing_sensitive: false,
  blocks: [
    { type: 'heading', text: 'Your basket is waiting', level: 1 },
    { type: 'paragraph', text: `${greet}, your items are still saved. You can finish your order whenever you are ready.` },
    { type: 'button', label: 'Return to checkout', href: '{{ checkout.recovery_url | url }}' },
    { type: 'text_link', label: 'Read our returns policy', href: `${SITE}/policies/refund-policy`, claims: [{ fact_id: 'fact_returns_policy_url' }] },
  ],
  footer: { elements: ['sender_identity', 'postal_address', 'unsubscribe_link', 'preferences_link'] },
  plain_text: `${greet},\n\nYour items are still saved. You can finish your order whenever you are ready.\n\nReturn to checkout: {{ checkout.recovery_url | url }}\n\nRead our returns policy: ${SITE}/policies/refund-policy\n\n${footerTxt}\nEmail preferences: {{ preferences_url | url }}`,
  variables_used: ['customer.first_name', 'checkout.recovery_url', 'store.name', 'store.postal_address', 'unsubscribe_url', 'preferences_url'],
});
console.log('fixture written to', OUT);
