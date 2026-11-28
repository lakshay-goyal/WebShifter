// Generates kit/schemas/<name>/1-0-0.schema.json. The JSON files are the source of truth once written;
// this script exists so the 1-0-0 schemas can be regenerated consistently. Run: node kit/scripts/build-schemas.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');
const V = '1-0-0';
const str = { type: 'string', minLength: 1 };
const anyStr = { type: 'string' };
const bool = { type: 'boolean' };
const obj = (properties, required = [], extra = {}) => ({ type: 'object', required, additionalProperties: false, properties, ...extra });
const arr = (items, extra = {}) => ({ type: 'array', items, ...extra });
const en = (...v) => ({ enum: v });
const head = (name, title, description) => ({
  $schema: 'https://json-schema.org/draft/2020-12/schema', $id: `urn:emailkit:${name}:${V}`, title, description,
});
const versionProps = (name) => ({ schema: { const: `urn:emailkit:${name}` }, schema_version: { type: 'string', pattern: '^1-[0-9]+-[0-9]+$' } });
const write = (name, schema) => {
  fs.mkdirSync(path.join(OUT, name), { recursive: true });
  fs.writeFileSync(path.join(OUT, name, `${V}.schema.json`), JSON.stringify(schema, null, 2) + '\n');
};

const STORE_ID = { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,62}$' };
const WORKFLOW_ID = { type: 'string', pattern: '^wf_[a-z0-9_]{3,60}$' };
const EMAIL_ID = { type: 'string', pattern: '^em_[a-z0-9_]{3,60}$' };
const FACT_ID = { type: 'string', pattern: '^fact_[a-z0-9_]{2,60}$' };
const SCENARIO_ID = { type: 'string', pattern: '^[a-z][a-z0-9_]{2,60}$' };
const EVENT = { type: 'string', pattern: '^[a-z][a-z0-9_]*\\.[a-z][a-z0-9_]*$' };
const VAR_PATH = { type: 'string', pattern: '^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)*$' };
const MARKET = { type: 'string', pattern: '^[A-Z]{2}$' };
const LANG = { type: 'string', pattern: '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' };
const DURATION = { type: 'string', format: 'duration' };
const SHA = { type: 'string', pattern: '^[0-9a-f]{64}$' };
const INSTANT = { type: 'string', format: 'date-time' };
const LEGAL_CLASS = en('transactional', 'commercial');
const TIER = en('T1', 'T2', 'T3', 'T4');
const CONSENT_BASIS = en('not_required', 'opt_out_regime', 'soft_opt_in', 'implied_consent', 'express_opt_in', 'corporate_subscriber_exempt', 'needs_review');
const AVAILABILITY = en('native', 'derivable', 'custom', 'unknown');
const FOOTER_ELEMENTS = en('sender_identity', 'postal_address', 'unsubscribe_link', 'preferences_link', 'contact_link', 'legal_identity', 'reason_for_email');

// ───────────────────────────── business-profile ─────────────────────────────
{
  const STATUS = en('user_provided', 'verified', 'inferred', 'needs_confirmation');
  const source = obj({
    type: en('brief', 'operator', 'website', 'document', 'snapshot'), url: { type: 'string', format: 'uri' },
    evidence: str, captured_at: INSTANT, document: str, note: anyStr,
  }, ['type']);
  const provenanceRules = [
    { if: { properties: { status: { const: 'verified' } }, required: ['status'] }, then: { required: ['source'], properties: { source: { required: ['type', 'evidence'] } } } },
    { if: { properties: { status: { const: 'needs_confirmation' } }, required: ['status'] }, then: { properties: { value: { type: 'null' } } }, else: { properties: { value: { not: { type: 'null' } } } } },
  ];
  const env = (value, description) => ({
    type: 'object', required: ['value', 'status'], additionalProperties: false, ...(description ? { description } : {}),
    properties: { value: { anyOf: [value, { type: 'null' }] }, status: STATUS, source: { $ref: '#/$defs/source' }, note: anyStr, suggestion: value, confirmed_at: INSTANT },
    allOf: provenanceRules,
  });
  const CATEGORIES = ['price', 'discount', 'promotion', 'coupon_code', 'free_shipping_threshold', 'shipping_time', 'delivery_promise', 'stock_availability',
    'returns_policy', 'refund_policy', 'warranty', 'guarantee', 'postal_address', 'phone', 'support_email', 'opening_hours', 'legal_identity',
    'registration_number', 'tax_number', 'loyalty_rules', 'referral_rules', 'product_claim', 'certification', 'origin', 'payment_terms', 'policy_url', 'other'];
  write('business-profile', {
    ...head('business-profile', 'Business profile', 'Evidenced facts about one store (PRD §9). Every value carries a provenance envelope. Every fact category except "other" is protected: it may not be "inferred".'),
    ...obj({
      ...versionProps('business-profile'),
      store_id: STORE_ID,
      website_url: { type: 'string', format: 'uri' },
      identity: obj({ business_name: env(str), description: env(str), legal_name: env(str) }, ['business_name']),
      business_model: env(en('b2c', 'b2b', 'both')),
      platform: obj({ commerce: env(str, 'e.g. shopify, woocommerce, custom, other'), email: env(str, 'e.g. klaviyo, shopify, custom-storefront, ses …') }, ['commerce', 'email']),
      markets: env(arr(MARKET, { minItems: 1, uniqueItems: true }), 'ISO 3166-1 alpha-2 codes'),
      languages: env(arr(LANG, { minItems: 1, uniqueItems: true })),
      currency: env({ type: 'string', pattern: '^[A-Z]{3}$' }),
      consent: obj({ model: env(en('single_opt_in', 'double_opt_in', 'soft_opt_in', 'none')), notes: env(str) }, ['model']),
      sender: obj({ from_name: env(str), from_address: env({ type: 'string', format: 'email' }), reply_to: env({ type: 'string', format: 'email' }), postal_address: env(str) }, ['from_name', 'from_address', 'postal_address']),
      voice: env(obj({ traits: arr(str), avoid: arr(str), examples: arr(str) }, ['traits'])),
      design_direction: env(str),
      personas: env(arr(obj({ name: str, description: str }, ['name']))),
      products: env(obj({ categories: arr(str), notes: anyStr }, ['categories'])),
      integrations: obj({ custom_events: env(arr(EVENT)), notes: env(str) }),
      business_calendar: obj({ timezone: str, working_days: arr(en('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'), { minItems: 1, uniqueItems: true }) }, ['timezone', 'working_days']),
      link_domains: arr({ type: 'string', format: 'hostname' }, { description: 'Domains that static links in emails may point to (rule K-01). Defaults to the website host.' }),
      facts: arr({
        ...obj({ id: FACT_ID, category: en(...CATEGORIES), value: { type: ['string', 'null'] }, url: { type: 'string', format: 'uri' }, status: STATUS, source: { $ref: '#/$defs/source' }, note: anyStr }, ['id', 'category', 'value', 'status']),
        allOf: [...provenanceRules, { if: { properties: { category: { const: 'other' } } }, else: { properties: { status: { not: { const: 'inferred' } } } } }],
      }),
      requirements: obj({ requested_scenarios: arr(SCENARIO_ID), excluded_scenarios: arr(SCENARIO_ID), notes: anyStr }, ['requested_scenarios', 'excluded_scenarios']),
      discrepancies: arr(obj({ field: str, operator_value: {}, site_value: {}, note: anyStr }, ['field'])),
      approval: { type: 'object', description: 'Informational only. The manifest is the authority for approvals; this field is excluded from hashes.' },
    }, ['schema', 'schema_version', 'store_id', 'website_url', 'identity', 'business_model', 'platform', 'markets', 'languages', 'consent', 'sender', 'voice', 'facts', 'requirements']),
    $defs: { source },
  });
}

// ───────────────────────────── site-snapshot ─────────────────────────────
{
  const ROLE = en('page_background', 'body_text', 'h1', 'h2', 'h3', 'link', 'primary_button', 'secondary_button', 'header', 'footer', 'product_card', 'price', 'badge', 'input');
  const loose = (properties, required = []) => ({ type: 'object', required, properties });
  write('site-snapshot', {
    ...head('site-snapshot', 'Site snapshot', 'Bounded, read-only capture of a store website (PRD §13.3). Page text is stored in separate files and is data, never instruction.'),
    ...obj({
      ...versionProps('site-snapshot'),
      store_id: STORE_ID,
      url: { type: 'string', format: 'uri' },
      captured_at: INSTANT,
      capture_mode: en('automated', 'manual', 'static'),
      toolkit_version: str,
      user_agent: anyStr,
      pages: arr(loose({
        url: { type: 'string', format: 'uri' }, path: anyStr, kind: en('home', 'collection', 'product', 'cart', 'about', 'contact', 'returns', 'shipping', 'policy', 'other'),
        status: { type: ['integer', 'null'] }, title: anyStr, lang: anyStr, meta_description: anyStr,
        text_file: { type: ['string', 'null'], description: 'Store-relative path of the captured visible text, e.g. site/pages/home.txt' },
        screens: loose({ desktop: { type: ['string', 'null'] }, mobile: { type: ['string', 'null'] }, elements: { type: 'object', additionalProperties: { type: 'string' } } }),
      }, ['url', 'kind'])),
      custom_properties: arr(loose({ name: { type: 'string', pattern: '^--' }, value: anyStr, scope: anyStr, page: anyStr }, ['name', 'value'])),
      roles: arr(loose({
        role: ROLE, page: anyStr, width: { type: 'integer' }, selector: anyStr, count: { type: 'integer' },
        styles: { type: 'object', additionalProperties: { type: 'string' }, description: 'Computed CSS values keyed by property name (color, background-color, font-family, font-size, font-weight, line-height, letter-spacing, text-transform, border, border-radius, padding, box-shadow).' },
      }, ['role', 'page', 'width', 'styles'])),
      fonts: arr(loose({ family: str, weight: anyStr, style: anyStr, status: anyStr, source: { type: ['string', 'null'] }, provider: { type: ['string', 'null'] } }, ['family'])),
      logo_candidates: arr(loose({
        kind: en('header_img', 'header_svg', 'jsonld', 'apple_touch_icon', 'og_image', 'favicon', 'supplied'), src: { type: ['string', 'null'] },
        file: { type: ['string', 'null'], description: 'Store-relative path of the saved file, e.g. site/assets/logo.png' }, width: { type: ['number', 'null'] }, height: { type: ['number', 'null'] }, format: { type: ['string', 'null'] }, alt: anyStr,
      }, ['kind'])),
      structured_data: arr({}),
      meta: loose({ lang: { type: ['string', 'null'] }, title: { type: ['string', 'null'] }, description: { type: ['string', 'null'] }, theme_color: { type: ['string', 'null'] } }),
      signals: { type: 'object', description: 'Raw platform signals recorded by the toolkit: generator meta, script hosts, global objects, cookies, response headers.' },
      platform: loose({ value: str, confidence: en('high', 'medium', 'low'), signals_used: arr(str) }, ['value', 'signals_used']),
      facts: arr(obj({ category: str, value: str, url: { type: 'string', format: 'uri' }, evidence: str, page_text_file: anyStr }, ['category', 'value', 'url', 'evidence']), { description: 'Candidate facts written by the website-analyzer skill; each evidence string must appear in the captured page text.' }),
      robots: loose({ fetched: bool, disallowed: arr(anyStr), skipped: arr(anyStr) }),
      capture_gaps: arr(loose({ url: anyStr, reason: str }, ['reason'])),
      log: arr(loose({ url: anyStr, action: str }, ['action'])),
    }, ['schema', 'schema_version', 'store_id', 'url', 'captured_at', 'capture_mode', 'pages', 'custom_properties', 'roles', 'fonts', 'logo_candidates', 'signals', 'capture_gaps']),
  });
}

// ───────────────────────────── tokens ─────────────────────────────
{
  const CONF = en('high', 'medium', 'low', 'default');
  write('brand-tokens', {
    ...head('brand-tokens', 'Brand tokens', 'What the website uses, in Design Tokens Community Group format (PRD §13.4). Every token records source and confidence under $extensions["dev.emailkit"].'),
    type: 'object', required: ['$extensions'],
    properties: {
      $description: anyStr,
      $extensions: { type: 'object', required: ['dev.emailkit'], properties: { 'dev.emailkit': { type: 'object', required: ['schema', 'schema_version'], properties: { schema: { const: 'urn:emailkit:brand-tokens' }, schema_version: { type: 'string', pattern: '^1-[0-9]+-[0-9]+$' } } } } },
    },
    additionalProperties: { $ref: '#/$defs/node' },
    $defs: {
      node: { type: 'object', if: { required: ['$value'] }, then: { $ref: '#/$defs/token' }, else: { properties: { $type: anyStr, $description: anyStr, $extensions: { type: 'object' } }, additionalProperties: { $ref: '#/$defs/node' } } },
      token: {
        type: 'object', required: ['$value', '$extensions'],
        properties: {
          $type: anyStr, $description: anyStr,
          $extensions: { type: 'object', required: ['dev.emailkit'], properties: { 'dev.emailkit': { type: 'object', required: ['source', 'confidence'], properties: {
            source: en('supplied', 'computed', 'custom_property', 'screenshot', 'default'), confidence: CONF, selector: anyStr, page: anyStr, corroborated_by: arr(anyStr), note: anyStr } } } },
        },
      },
    },
  });

  const tok = (type, value) => obj({
    $type: { const: type }, $value: value, $description: anyStr,
    $extensions: { type: 'object', required: ['dev.emailkit'], properties: { 'dev.emailkit': { $ref: '#/$defs/trace' } } },
  }, ['$type', '$value', '$extensions']);
  const ref = (n) => ({ $ref: `#/$defs/${n}` });
  const group = (names, t) => obj(Object.fromEntries(names.map((n) => [n, typeof t === 'string' ? ref(t) : t])), names);
  const sEnum = (...v) => tok('string', en(...v));
  write('email-tokens', {
    ...head('email-tokens', 'Email tokens', 'Email-safe design tokens (PRD §13.5): static 6-digit hex colours, px sizes, font stacks ending in a generic family. No aliases, variables or other units. The /layout group is the only part templates are authored against; every other group reaches templates mechanically through design/theme.mjml.'),
    ...obj({
      $description: anyStr,
      $extensions: { type: 'object', required: ['dev.emailkit'], properties: { 'dev.emailkit': { type: 'object', required: ['schema', 'schema_version'], properties: { schema: { const: 'urn:emailkit:email-tokens' }, schema_version: { type: 'string', pattern: '^1-[0-9]+-[0-9]+$' } } } } },
      color: obj({
        surface: group(['page', 'content', 'footer'], 'color'),
        text: group(['body', 'heading', 'muted', 'footer', 'link'], 'color'),
        action: obj({ primary: group(['fill', 'text'], 'color'), secondary: group(['text', 'border'], 'color') }, ['primary', 'secondary']),
        accent: group(['default'], 'color'),
        border: group(['default'], 'color'),
        dark: obj({
          surface: group(['page', 'content', 'footer'], 'color'), text: group(['body', 'heading', 'muted', 'footer', 'link'], 'color'),
          action: obj({ primary: group(['fill', 'text'], 'color') }, ['primary']), border: group(['default'], 'color'),
        }, ['surface', 'text', 'action', 'border']),
      }, ['surface', 'text', 'action', 'accent', 'border', 'dark']),
      font: group(['heading', 'body'], 'fontFamily'),
      size: group(['h1', 'h2', 'h3', 'body', 'small'], 'px'),
      weight: group(['heading', 'body', 'bold', 'button'], 'weight'),
      lineHeight: group(['heading', 'body'], 'px'),
      radius: group(['button', 'card', 'image'], 'px'),
      space: group(['xs', 'sm', 'md', 'lg', 'xl'], 'px'),
      border: group(['width'], 'px'),
      button: obj({ paddingY: ref('px'), paddingX: ref('px'), textTransform: sEnum('none', 'uppercase'), letterSpacing: ref('px') }, ['paddingY', 'paddingX', 'textTransform', 'letterSpacing']),
      logo: obj({
        src: tok('string', { type: 'string', pattern: '^(https://[^\\s]+)?$', description: 'Absolute HTTPS URL of the hosted logo, or "" when it still needs hosting or no logo exists (templates then show a text wordmark).' }),
        file: tok('string', { type: 'string', description: 'Store-relative path of the saved raster file (PNG, JPEG or GIF), or "".' }),
        width: ref('px'), height: ref('px'), alt: tok('string', anyStr), needsHosting: tok('boolean', bool), darkSafe: tok('boolean', bool),
      }, ['src', 'file', 'width', 'height', 'alt', 'needsHosting', 'darkSafe']),
      layout: obj({
        contentWidth: ref('px'), textAlign: sEnum('left', 'center'), headerAlign: sEnum('left', 'center'), buttonAlign: sEnum('left', 'center'),
        buttonWidth: sEnum('auto', 'full'), heroPattern: sEnum('none', 'image', 'color_band'),
      }, ['contentWidth', 'textAlign', 'headerAlign', 'buttonAlign', 'buttonWidth', 'heroPattern']),
    }, ['$extensions', 'color', 'font', 'size', 'weight', 'lineHeight', 'radius', 'space', 'border', 'button', 'logo', 'layout']),
    $defs: {
      trace: {
        type: 'object', required: ['derived_from', 'transform', 'confidence'],
        properties: {
          derived_from: { type: ['string', 'null'], description: 'Dot path of the brand token this was derived from, or null for a default.' },
          transform: str, confidence: CONF, original: {}, ratio: { type: 'number' }, note: anyStr,
          contrast: { type: 'object', required: ['against', 'ratio', 'required'], properties: { against: str, ratio: { type: 'number' }, required: { type: 'number' } } },
        },
      },
      color: tok('color', { type: 'string', pattern: '^#[0-9a-f]{6}$' }),
      px: tok('dimension', obj({ value: { type: 'number', minimum: 0 }, unit: { const: 'px' } }, ['value', 'unit'])),
      fontFamily: tok('fontFamily', arr(str, { minItems: 2 })),
      weight: tok('fontWeight', { type: 'integer', minimum: 100, maximum: 900 }),
    },
  });
}

// ───────────────────────────── email-plan ─────────────────────────────
write('email-plan', {
  ...head('email-plan', 'Email plan', 'Scenario decisions and the two classifications of every planned email (PRD §11.3, §12). A workflow has exactly one legal class; a scenario with mixed classes or several trigger events yields several workflows.'),
  ...obj({
    ...versionProps('email-plan'),
    store_id: STORE_ID,
    scenario_library_version: str,
    business_model: en('b2c', 'b2b', 'both'),
    platform: obj({ commerce: str, email: str }, ['commerce', 'email']),
    runtime_profile: { enum: ['email/2'], description: 'Set when the package targets the agency plugin runtimes; scenarios whose triggers that runtime cannot execute are blocked_on_runtime.' },
    markets: arr(MARKET, { minItems: 1, uniqueItems: true }),
    languages: arr(LANG, { minItems: 1, uniqueItems: true }),
    scenarios: {
      type: 'object', propertyNames: SCENARIO_ID,
      additionalProperties: obj({
        decision: en('included', 'excluded', 'blocked_on_integration', 'blocked_on_runtime'), reason: str,
        workflow_ids: arr(WORKFLOW_ID, { uniqueItems: true }),
        prerequisites: arr(obj({ name: str, met: { type: ['boolean', 'null'] }, note: anyStr }, ['name', 'met'])),
      }, ['decision', 'reason']),
    },
    workflows: {
      type: 'object', propertyNames: WORKFLOW_ID,
      additionalProperties: obj({
        scenario: SCENARIO_ID, name: str, legal_class: LEGAL_CLASS, trigger_event: EVENT, availability: AVAILABILITY,
        consent_by_market: { type: 'object', propertyNames: MARKET, additionalProperties: obj({ basis: CONSENT_BASIS, evidence: anyStr, review_required: bool, note: anyStr }, ['basis', 'review_required']) },
        email_ids: arr(EMAIL_ID, { minItems: 1, uniqueItems: true }),
        timings: arr(obj({
          id: str, description: str, value: DURATION, calendar: en('elapsed', 'business_days'),
          basis: en('vendor_recommendation', 'assumption', 'operator'), evidence: anyStr, confirmed: bool,
        }, ['id', 'value', 'basis', 'confirmed'])),
        footer_requirements: arr(FOOTER_ELEMENTS, { uniqueItems: true }),
        notes: anyStr,
      }, ['scenario', 'legal_class', 'trigger_event', 'availability', 'consent_by_market', 'email_ids', 'timings']),
    },
    emails: {
      type: 'object', propertyNames: EMAIL_ID,
      additionalProperties: obj({
        workflow_id: WORKFLOW_ID, purpose: str, legal_class: LEGAL_CLASS, legal_test_applied: { type: 'integer', minimum: 1, maximum: 6 },
        classification_inputs: obj({
          function: str, sender_persona: en('brand', 'named_person', 'team', 'system'), desired_action: str,
          urgency: en('low', 'medium', 'high'), module_count: { type: 'integer', minimum: 0 }, has_offer: bool,
          needs_product_imagery: bool, sequence_position: { type: 'integer', minimum: 1 },
        }, ['function', 'sender_persona', 'desired_action', 'urgency', 'module_count', 'has_offer']),
        presentation_tier: TIER, tier_rule_applied: { type: 'integer', minimum: 1, maximum: 5 },
        tier_modifier: str, tier_override: obj({ from: TIER, reason: str }, ['from', 'reason']),
        languages: arr(LANG, { minItems: 1, uniqueItems: true }), motion: en('none', 'gif', 'css'),
        modules: arr(str), notes: anyStr,
      }, ['workflow_id', 'purpose', 'legal_class', 'legal_test_applied', 'classification_inputs', 'presentation_tier', 'tier_rule_applied', 'languages', 'motion']),
    },
    operator_supplies: arr(obj({ item: str, needed_for: arr(str), status: en('supplied', 'missing') }, ['item', 'needed_for', 'status'])),
    assumptions: arr(str),
    compliance_flags: arr(obj({ workflow_id: WORKFLOW_ID, market: MARKET, reason: str }, ['workflow_id', 'market', 'reason'])),
    open_questions: arr(str),
  }, ['schema', 'schema_version', 'store_id', 'scenario_library_version', 'business_model', 'markets', 'languages', 'scenarios', 'workflows', 'emails']),
});

// ───────────────────────────── workflow ─────────────────────────────
{
  const d = (n) => ({ $ref: `#/$defs/${n}` });
  const literal = { anyOf: [{ type: ['string', 'number', 'boolean'] }, arr({ type: ['string', 'number', 'boolean'] })] };
  const variableBase = {
    path: VAR_PATH, type: en('string', 'number', 'money', 'date', 'url', 'boolean', 'array', 'object'), required: bool, fallback: anyStr,
    source: en('event', 'customer_profile', 'store', 'computed'), pii: en('none', 'personal', 'sensitive'),
    context: arr(en('html_text', 'html_attr', 'url', 'subject'), { uniqueItems: true }), trusted_html: bool, example: {}, description: anyStr,
    platform_map: { type: 'object', description: 'Target-specific names, filled by the handoff stage only.' },
  };
  write('workflow', {
    ...head('workflow', 'Canonical workflow', 'One platform-agnostic, declarative email automation (PRD §11, §18). No platform names; conditions are structured, never free text.'),
    ...obj({
      ...versionProps('workflow'),
      workflow_id: WORKFLOW_ID, revision: { type: 'integer', minimum: 1 }, name: str, scenario: SCENARIO_ID,
      status: en('draft', 'validated', 'blocked_on_integration'),
      objective: str, legal_class: LEGAL_CLASS,
      audience: obj({ business_model: en('b2c', 'b2b', 'both'), segment: d('condition'), description: anyStr }, ['business_model']),
      consent: obj({
        by_market: arr(obj({ market: MARKET, basis: CONSENT_BASIS, evidence: anyStr, review_required: bool, note: anyStr }, ['market', 'basis'])),
        unsubscribe: en('required', 'not_required'), footer_requirements: arr(FOOTER_ELEMENTS, { uniqueItems: true }),
      }, ['by_market', 'unsubscribe', 'footer_requirements']),
      trigger: obj({
        event: EVENT, subject: en('customer', 'checkout', 'cart', 'order', 'fulfillment', 'refund', 'payment', 'product', 'company', 'invoice', 'quote', 'inquiry', 'lead', 'subscription'),
        availability: AVAILABILITY, derivation: obj({ from: EVENT, absent: EVENT, window: DURATION, description: anyStr, inactive_days: { type: 'integer', minimum: 1, maximum: 730 }, unengaged_days: { type: 'integer', minimum: 1, maximum: 730 } }, ['from']),
        offset: { type: 'string', pattern: '^-?P' }, at_local_time: { type: 'string', pattern: '^[0-2][0-9]:[0-5][0-9]$' },
      }, ['event', 'subject', 'availability']),
      entry: obj({
        filter: d('condition'), dedupe_key: str,
        reentry: obj({ policy: en('never', 'always', 'after_interval', 'once_per_subject'), min_interval: DURATION, scope: en('customer', 'subject') }, ['policy']),
      }, ['dedupe_key', 'reentry']),
      guard: d('condition'),
      exit_conditions: arr(obj({ id: d('stepId'), description: str, when: d('condition'), outcome: str }, ['id', 'description', 'when', 'outcome'])),
      suppression: obj({ states: arr(en('unsubscribed', 'bounced', 'complained', 'manually_suppressed'), { uniqueItems: true }), lists: arr(str), note: anyStr }, ['states']),
      frequency: obj({ respect_global_cap: bool, min_gap_between_marketing_emails: DURATION }, ['respect_global_cap']),
      send_window: obj({
        timezone: en('recipient', 'store'), fallback_timezone: str,
        allowed: arr(obj({ days: arr(en('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'), { minItems: 1, uniqueItems: true }), from: { type: 'string', pattern: '^[0-2][0-9]:[0-5][0-9]$' }, to: { type: 'string', pattern: '^[0-2][0-9]:[0-5][0-9]$' } }, ['days', 'from', 'to']), { minItems: 1 }),
      }, ['timezone', 'fallback_timezone', 'allowed']),
      priority: { type: 'integer' }, mutually_exclusive_with: arr(WORKFLOW_ID),
      max_duration: DURATION,
      start_at: d('stepId'),
      steps: arr({ type: 'object', required: ['type'], discriminator: { propertyName: 'type' }, oneOf: [d('waitStep'), d('sendStep'), d('branchStep'), d('exitStep')] }, { minItems: 1 }),
      sequence_summary: arr(obj({ step: d('stepId'), email_id: EMAIL_ID, position: { type: 'integer', minimum: 1 }, of: { type: 'integer', minimum: 1 } }, ['step', 'email_id', 'position', 'of']), { description: 'Derived by `workflow summarize`; never hand-written. Excludes durations on purpose.' }),
      variables: arr(obj({ ...variableBase, items: arr(obj({ ...variableBase }, ['path', 'type'])) }, ['path', 'type', 'required', 'source', 'pii'])),
      integration: obj({ required_events: arr(EVENT, { uniqueItems: true }), required_capabilities: arr(str, { uniqueItems: true }), custom_events: arr(EVENT), notes: anyStr }, ['required_events', 'required_capabilities']),
      error_handling: obj({
        missing_required_variable: en('skip_send_and_exit', 'skip_send', 'exit'),
        send_failure: obj({ retry: obj({ max_attempts: { type: 'integer', minimum: 0 }, backoff: en('exponential', 'fixed'), initial: DURATION }, ['max_attempts']), then: en('exit', 'continue') }, ['retry', 'then']),
        late_wake: obj({ max_lateness: DURATION, then: en('skip_send', 'send', 'exit') }, ['max_lateness', 'then']),
        idempotency_key: str,
      }, ['missing_required_variable', 'send_failure', 'idempotency_key']),
      expected_outcome: obj({ primary_metric: str, definition: str }, ['primary_metric', 'definition']),
      validation: obj({ last_checked_revision: { type: 'integer' }, result: en('pass', 'fail') }),
      provenance: obj({ scenario_library_version: str, generated_by: str, skeleton: anyStr }),
    }, ['schema', 'schema_version', 'workflow_id', 'revision', 'name', 'scenario', 'objective', 'legal_class', 'audience', 'consent', 'trigger', 'entry',
      'exit_conditions', 'start_at', 'steps', 'variables', 'integration', 'error_handling', 'expected_outcome']),
    $defs: {
      stepId: { type: 'string', pattern: '^[a-z][a-z0-9_]{1,40}$' },
      timingSource: obj({ kind: en('vendor_recommendation', 'assumption', 'operator'), evidence: anyStr, confirmed: bool, note: anyStr }, ['kind']),
      waitStep: obj({ id: d('stepId'), type: { const: 'wait' }, duration: DURATION, calendar: { enum: ['elapsed', 'business_days'], default: 'elapsed' }, next: d('stepId'), timing_source: d('timingSource') }, ['id', 'type', 'duration', 'next']),
      sendStep: obj({ id: d('stepId'), type: { const: 'send_email' }, email_id: EMAIL_ID, next: d('stepId') }, ['id', 'type', 'email_id', 'next']),
      branchStep: obj({ id: d('stepId'), type: { const: 'branch' }, cases: arr(obj({ when: d('condition'), next: d('stepId') }, ['when', 'next']), { minItems: 1 }), default: d('stepId') }, ['id', 'type', 'cases', 'default']),
      exitStep: obj({ id: d('stepId'), type: { const: 'exit' }, outcome: str }, ['id', 'type', 'outcome']),
      condition: { oneOf: [
        obj({ all: arr(d('condition'), { minItems: 1 }) }, ['all']),
        obj({ any: arr(d('condition'), { minItems: 1 }) }, ['any']),
        obj({ not: d('condition') }, ['not']),
        d('factTest'), d('eventTest'),
      ] },
      factTest: obj({ fact: VAR_PATH, op: en('eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains', 'exists', 'not_exists'), value: literal }, ['fact', 'op']),
      eventTest: obj({ event_occurred: obj({ event: EVENT, since: { type: 'string', pattern: '^(run_start|trigger_time|P.+)$' }, match: { type: 'object', additionalProperties: { type: ['string', 'number', 'boolean'] } } }, ['event', 'since']) }, ['event_occurred']),
    },
  });
}

// ───────────────────────────── email-content ─────────────────────────────
{
  const d = (n) => ({ $ref: `#/$defs/${n}` });
  const common = { id: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,40}$' }, claims: d('claims') };
  const block = (type, props, required = []) => obj({ type: { const: type }, ...common, ...props }, ['type', ...required]);
  const blocks = {
    heading: block('heading', { text: str, level: en(1, 2, 3) }, ['text']),
    paragraph: block('paragraph', { text: str, style: en('normal', 'lead', 'muted') }, ['text']),
    button: block('button', { label: str, href: str, variant: en('primary', 'secondary') }, ['label', 'href']),
    text_link: block('text_link', { label: str, href: str }, ['label', 'href']),
    line_items: block('line_items', { source: VAR_PATH, limit: { type: 'integer', minimum: 1, maximum: 10 }, columns: arr(en('image', 'title', 'quantity', 'price'), { uniqueItems: true }) }, ['source']),
    product_row: block('product_row', { source: VAR_PATH, limit: { type: 'integer', minimum: 1, maximum: 4 }, cta_label: str }, ['source']),
    key_value: block('key_value', { rows: arr(obj({ label: str, value: str }, ['label', 'value']), { minItems: 1 }) }, ['rows']),
    list: block('list', { items: arr(str, { minItems: 1 }), ordered: bool }, ['items']),
    image: block('image', { src: str, alt: anyStr, width: { type: 'integer', minimum: 1 }, height: { type: 'integer', minimum: 1 }, href: str }, ['src', 'alt', 'width']),
    hero: block('hero', { image: obj({ src: str, alt: anyStr, width: { type: 'integer', minimum: 1 }, height: { type: 'integer', minimum: 1 } }, ['src', 'alt', 'width']), heading: str, text: str }),
    divider: block('divider', {}),
    code: block('code', { value: str, label: str }, ['value']),
    signature: block('signature', { name: str, role: str, text: str }, ['name']),
    conditional: block('conditional', {
      if: { type: 'string', pattern: '^[a-z][a-z0-9_.]*( (==|!=|>|>=|<|<=) ("[^"]*"|-?[0-9.]+|true|false))?$', description: 'Variable presence or boolean, or one comparison to a literal (PRD §14.4).' },
      blocks: d('blockList'), else: d('blockList'),
    }, ['if', 'blocks']),
  };
  write('email-content', {
    ...head('email-content', 'Email content', 'Structure plus words for one email in one language (PRD §18.8). No styling. Placeholders use the neutral restricted-Liquid syntax (PRD §14.4).'),
    ...obj({
      ...versionProps('email-content'),
      email_id: EMAIL_ID, lang: LANG, dir: en('ltr', 'rtl'),
      subject: { type: 'string', minLength: 1, maxLength: 150 }, preview_text: { type: 'string', minLength: 1, maxLength: 200 },
      timing_sensitive: bool,
      blocks: d('blockList'),
      footer: obj({ elements: arr(FOOTER_ELEMENTS, { uniqueItems: true }), note: anyStr }, ['elements']),
      plain_text: str,
      variables_used: arr(VAR_PATH, { uniqueItems: true }),
      notes: anyStr,
    }, ['schema', 'schema_version', 'email_id', 'lang', 'subject', 'preview_text', 'timing_sensitive', 'blocks', 'footer', 'plain_text', 'variables_used']),
    $defs: {
      claims: arr(obj({ fact_id: FACT_ID }, ['fact_id']), { minItems: 1 }),
      blockList: arr({ type: 'object', required: ['type'], discriminator: { propertyName: 'type' }, oneOf: Object.keys(blocks).map((k) => d(`block_${k}`)) }, { minItems: 1 }),
      ...Object.fromEntries(Object.entries(blocks).map(([k, v]) => [`block_${k}`, v])),
    },
  });
}

// ───────────────────────────── manifest ─────────────────────────────
{
  const approval = obj({ status: en('pending', 'approved'), by: str, at: INSTANT, covers_sha256: SHA, covers: arr(str) }, ['status']);
  write('manifest', {
    ...head('manifest', 'Run manifest', 'Written only by the toolkit. Records input hashes per artifact, stage results and approvals (PRD §17.4–17.6).'),
    ...obj({
      ...versionProps('manifest'),
      store_id: STORE_ID, website_url: { type: 'string', format: 'uri' }, toolkit_version: str, created_at: INSTANT,
      package_revision: { type: 'integer', minimum: 0 },
      handoff_targets: arr(str),
      stages: { type: 'object', additionalProperties: {
        type: 'object', required: ['status'],
        properties: { status: en('pending', 'in_progress', 'blocked_on_approval', 'complete', 'failed'), recorded_at: INSTANT, reason: anyStr, validators: arr({ type: 'object' }), findings: arr({ type: 'object' }) },
      } },
      artifacts: { type: 'object', additionalProperties: obj({
        stage: str, sha256: { anyOf: [SHA, { type: 'null' }] }, inputs: { type: 'object', additionalProperties: { anyOf: [SHA, { type: 'null' }] } },
        recorded_at: INSTANT, toolkit_version: str, skill_version: { type: ['string', 'null'] },
      }, ['stage', 'sha256', 'inputs']) },
      approvals: obj({ profile: approval, plan: approval, release: approval }, ['profile', 'plan', 'release']),
    }, ['schema', 'schema_version', 'store_id', 'website_url', 'toolkit_version', 'package_revision', 'stages', 'artifacts', 'approvals']),
  });
}

// ───────────────────────────── validation-report ─────────────────────────────
{
  const READY = en('ready', 'ready_with_warnings', 'blocked');
  write('validation-report', {
    ...head('validation-report', 'Validation report', 'Output of the audit (PRD §23.3). Contains no timestamps so that the same artifacts give the same report. Only this report can confer deployment readiness, and only for the artifact hashes listed in "covers".'),
    ...obj({
      ...versionProps('validation-report'),
      store_id: STORE_ID, package_revision: { type: 'integer', minimum: 0 }, check_catalogue_version: str, toolkit_version: str,
      summary: obj({ critical: { type: 'integer', minimum: 0 }, warning: { type: 'integer', minimum: 0 }, info: { type: 'integer', minimum: 0 }, deployment_ready: bool, ready_artifacts: { type: 'integer', minimum: 0 }, blocked_artifacts: { type: 'integer', minimum: 0 } },
        ['critical', 'warning', 'info', 'deployment_ready', 'ready_artifacts', 'blocked_artifacts']),
      findings: arr(obj({
        id: str, check: str, severity: en('critical', 'warning', 'info'),
        area: en('workflow', 'content', 'template', 'tokens', 'integration', 'compliance', 'profile', 'plan', 'site', 'workbook', 'handoff', 'package'),
        artifact: str, location: anyStr, message: str, recommended_fix: anyStr, blocks_deployment: bool, owner_skill: str,
        source: en('deterministic', 'review'),
      }, ['id', 'check', 'severity', 'area', 'artifact', 'location', 'message', 'recommended_fix', 'blocks_deployment', 'owner_skill', 'source'])),
      checks: arr(obj({ check: str, status: en('run', 'skipped'), reason: anyStr }, ['check', 'status']), { description: 'Every check group and whether it ran. A skipped check is never a pass.' }),
      review: obj({
        status: en('not_run', 'complete', 'partial'),
        emails: { type: 'object', propertyNames: EMAIL_ID, additionalProperties: obj({ content_sha256: SHA, lang: LANG, questions_answered: { type: 'integer', minimum: 0 } }, ['content_sha256']) },
      }, ['status'], { description: 'The model review pass (REV-* findings). Review findings are kept across deterministic re-runs only while the reviewed content hash is unchanged.' }),
      readiness: obj({
        workflows: { type: 'object', propertyNames: WORKFLOW_ID, additionalProperties: READY },
        emails: { type: 'object', propertyNames: EMAIL_ID, additionalProperties: READY },
      }, ['workflows', 'emails']),
      covers: { type: 'object', additionalProperties: SHA, description: 'Store-relative path → SHA-256 of every artifact that was audited.' },
    }, ['schema', 'schema_version', 'store_id', 'package_revision', 'check_catalogue_version', 'summary', 'findings', 'checks', 'review', 'readiness', 'covers']),
  });
}
console.log('schemas written:', fs.readdirSync(OUT).join(', '));
