#!/usr/bin/env node
// Maintainer tool: regenerate agents/contracts/whatsapp/conversation-vectors.json from the
// reference engine (kit/lib/runtime-engine.mjs, byte-identical to the Shopify engine).
// Review the diff by hand: an expectation that changes is a runtime behaviour change that
// the PHP engine must match before the contract is synced.
//   node kit/scripts/build-conversation-vectors.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runConversationCase } from '../lib/vectors.mjs';
import { validateWhatsAppChatbotWorkflowPackage } from '../lib/runtime-engine.mjs';

const target = fileURLToPath(new URL('../../../contracts/whatsapp/conversation-vectors.json', import.meta.url));
const T = 1799042400000; // Monday 2027-01-04 06:00 UTC, 11:30 in Asia/Kolkata
const MIN = 60_000, HOUR = 3_600_000;

const text = (id, en, hi, extra = {}) => [
  { id, locale: 'en', kind: 'text', body: en, labels: {}, variables: [], fact_ids: [], ...extra },
  { id, locale: 'hi', kind: 'text', body: hi, labels: {}, variables: [], fact_ids: [], ...extra },
];
const choice = (id, kind, en, hi, labelsEn, labelsHi, extra = {}) => [
  { id, locale: 'en', kind, body: en, labels: labelsEn, variables: [], fact_ids: [], ...(kind === 'list' ? { list_button: 'Topics' } : {}), ...extra },
  { id, locale: 'hi', kind, body: hi, labels: labelsHi, variables: [], fact_ids: [], ...(kind === 'list' ? { list_button: 'विषय' } : {}), ...extra },
];
const runtime = (name, key, max) => ({ name, source: 'runtime', runtime_key: key, max_length: max, sensitive: false });
const contactFact = { name: 'contact', source: 'fact', fact_id: 'contact', max_length: 80, sensitive: false };

const base = {
  version: '1.0.0',
  profile: {
    name: 'Vector Demo Store', languages: ['en', 'hi'], default_language: 'en',
    facts: [
      { id: 'contact', text: 'support@vector.example', status: 'confirmed' },
      { id: 'about', text: 'Vector Demo Store is a fictional shop used only for runtime tests.', status: 'confirmed' },
    ],
  },
  graph: {
    entry: 'main',
    handlers: { menu: 'main', human: 'human', stop: 'stop', unknown: 'unknown', timeout: 'timeout', expired: 'expired', after_hours: 'after_hours', unsupported: 'unsupported' },
    keywords: { menu: ['menu', 'मेनू'], human: ['human', 'agent'], stop: ['stop', 'बंद'] },
    max_auto_steps: 30,
    nodes: [
      { id: 'main', type: 'menu', message_id: 'main', options: [
        { id: 'order', to: 'order_ref' }, { id: 'faq', to: 'faq' }, { id: 'account', to: 'account_hello' },
        { id: 'billing', to: 'billing_check' }, { id: 'help', to: 'human' }, { id: 'language', to: 'language' }, { id: 'done', to: 'closed' }] },
      { id: 'language', type: 'menu', message_id: 'language', options: [{ id: 'en', to: 'main', locale: 'en' }, { id: 'hi', to: 'main', locale: 'hi' }] },
      { id: 'order_ref', type: 'input', message_id: 'order_ref', capture: { field: 'order_number', validation: 'reference', max_length: 40 }, next: 'order_lookup', max_attempts: 2, outcomes: { invalid: 'order_ref', exhausted: 'human' } },
      { id: 'order_lookup', type: 'lookup', capability: 'order_status', lookup: 'order_status', inputs: { order_number: 'order_number' },
        outcomes: { found: 'order_found', not_found: 'order_missing', error: 'order_error', unavailable: 'human' } },
      { id: 'order_found', type: 'message', message_id: 'order_found', next: 'resolution' },
      { id: 'order_missing', type: 'message', message_id: 'order_missing', next: 'resolution' },
      { id: 'order_error', type: 'message', message_id: 'order_error', next: 'human' },
      { id: 'faq', type: 'message', message_id: 'faq', next: 'resolution' },
      { id: 'account_hello', type: 'message', message_id: 'account_hello', next: 'resolution' },
      { id: 'billing_check', type: 'decision', outcomes: { approved: 'faq', unavailable: 'human' } },
      { id: 'resolution', type: 'menu', message_id: 'resolution', options: [{ id: 'yes', to: 'closed' }, { id: 'no', to: 'human' }, { id: 'menu', to: 'main' }] },
      { id: 'human', type: 'handoff', message_id: 'human' },
      { id: 'after_hours', type: 'handoff', message_id: 'after_hours' },
      { id: 'unknown', type: 'menu', message_id: 'unknown', options: [{ id: 'menu', to: 'main' }, { id: 'human', to: 'human' }, { id: 'done', to: 'closed' }] },
      { id: 'unsupported', type: 'message', message_id: 'unsupported', next: 'unknown' },
      { id: 'timeout', type: 'end', message_id: 'timeout' },
      { id: 'expired', type: 'end', message_id: 'expired' },
      { id: 'stop', type: 'end', message_id: 'stop' },
      { id: 'closed', type: 'end', message_id: 'closed' },
    ],
  },
  messages: [
    ...choice('main', 'list', 'Welcome. Choose a topic or type MENU at any time.', 'स्वागत है। एक विषय चुनें।',
      { order: 'Track an order', faq: 'About us', account: 'My account', billing: 'Billing', help: 'Talk to a person', language: 'Language', done: 'Finish' },
      { order: 'ऑर्डर ट्रैक करें', faq: 'हमारे बारे में', account: 'मेरा खाता', billing: 'बिलिंग', help: 'व्यक्ति से बात', language: 'भाषा', done: 'समाप्त' }),
    ...choice('language', 'buttons', 'Choose your language.', 'अपनी भाषा चुनें।', { en: 'English', hi: 'हिन्दी' }, { en: 'English', hi: 'हिन्दी' }),
    ...text('order_ref', 'Send your order number, for example 1001.', 'अपना ऑर्डर नंबर भेजें, जैसे 1001.'),
    ...text('order_found', 'Order {{number}} is {{status}} ({{fulfillment}}). Track it: {{tracking}}', 'ऑर्डर {{number}}: {{status}} ({{fulfillment}}). ट्रैक करें: {{tracking}}',
      { variables: [runtime('number', 'order.number', 40), runtime('status', 'order.status', 40), runtime('fulfillment', 'order.fulfillment_status', 40), runtime('tracking', 'order.tracking_url', 300)] }),
    ...text('order_missing', 'We could not match that order to this WhatsApp number.', 'हम उस ऑर्डर को इस नंबर से नहीं मिला सके।'),
    ...text('order_error', 'Order lookup is unavailable right now.', 'ऑर्डर खोज अभी उपलब्ध नहीं है।'),
    ...text('faq', '{{about}}', '{{about}}', { variables: [{ name: 'about', source: 'fact', fact_id: 'about', max_length: 200, sensitive: false }], fact_ids: ['about'] }),
    ...text('account_hello', 'Hi {{first_name}}, account help for {{store}} is on our website.', 'नमस्ते {{first_name}}, {{store}} खाता सहायता वेबसाइट पर है।',
      { variables: [runtime('first_name', 'customer.first_name', 40), runtime('store', 'store.name', 100)] }),
    ...choice('resolution', 'buttons', 'Did that help?', 'क्या इससे मदद मिली?', { yes: 'Yes, finish', no: 'Still need help', menu: 'Main menu' }, { yes: 'हाँ, समाप्त', no: 'और मदद चाहिए', menu: 'मुख्य मेनू' }),
    ...text('human', 'A person will reply here. You can also email {{contact}}.', 'एक व्यक्ति यहाँ जवाब देगा। ईमेल: {{contact}}', { variables: [contactFact], fact_ids: ['contact'] }),
    ...text('after_hours', 'We are closed now. A person will reply when we open. Email {{contact}}.', 'हम अभी बंद हैं। खुलने पर जवाब देंगे। ईमेल: {{contact}}', { variables: [contactFact], fact_ids: ['contact'] }),
    ...choice('unknown', 'buttons', 'Sorry, I did not understand. Choose an option.', 'माफ़ करें, समझ नहीं आया। एक विकल्प चुनें।', { menu: 'Main menu', human: 'Human support', done: 'Finish' }, { menu: 'मुख्य मेनू', human: 'मानव सहायता', done: 'समाप्त' }),
    ...text('unsupported', 'I cannot open attachments here.', 'मैं यहाँ अटैचमेंट नहीं खोल सकता।'),
    ...text('timeout', 'This chat timed out after inactivity.', 'निष्क्रियता के कारण चैट समाप्त हुई।'),
    ...text('expired', 'Internal expired marker; never sent.', 'आंतरिक समाप्ति चिह्न; कभी नहीं भेजा जाता।'),
    ...text('stop', 'You are unsubscribed. Reply START to receive messages again.', 'आपकी सदस्यता समाप्त। फिर से संदेशों के लिए START भेजें।'),
    ...text('closed', 'Thanks. This conversation is closed.', 'धन्यवाद। यह बातचीत बंद है।'),
  ],
  templates: [],
};
const optIn = structuredClone(base);
optIn.graph.keywords.opt_in = ['subscribe', 'yes please'];
validateWhatsAppChatbotWorkflowPackage(base); validateWhatsAppChatbotWorkflowPackage(optIn);

const hours = { timezone: 'Asia/Kolkata', weekly: { mon: [['09:00', '18:00']], tue: [['09:00', '18:00']], wed: [['09:00', '18:00']], thu: [['09:00', '18:00']], fri: [['09:00', '13:00'], ['14:00', '18:00']] } };
const hi = (at, inbound, token) => ({ at, token, inbound });
const t = (txt) => ({ kind: 'text', text: txt });
const pick = (option) => ({ kind: 'choice', option });
const found = { outcome: 'found', values: { 'order.number': '#1001', 'order.status': 'paid', 'order.fulfillment_status': 'shipped', 'order.tracking_url': 'https://track.example/1001' } };

const cases = [
  ['greeting_list_menu', 'First message starts at the entry list menu in the default language', [hi(T, t('Hello'), 'a')]],
  ['faq_fact_then_close', 'FAQ renders a confirmed fact, resolution closes', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('faq'), 'b'), hi(T + 2 * MIN, pick('yes'), 'c')]],
  ['menu_text_label_match', 'Typing a visible option label selects it', [hi(T, t('Hi'), 'a'), hi(T + MIN, t('about us'), 'b')]],
  ['menu_number_match', 'Typing a 1-based option number selects it', [hi(T, t('Hi'), 'a'), hi(T + MIN, t('2'), 'b')]],
  ['unknown_text_recovery', 'Unmatched text on a menu routes to the unknown handler, which recovers to the menu', [hi(T, t('Hi'), 'a'), hi(T + MIN, t('where is my parcel'), 'b'), hi(T + 2 * MIN, pick('menu'), 'c')]],
  ['stale_choice_rejected', 'A reply from an older prompt token goes to unknown', [hi(T, t('Hi'), 'a'), hi(T + MIN, { kind: 'choice', choice: 'old_0:1' }, 'b')]],
  ['input_invalid_then_valid', 'Invalid reference retries, valid reference continues; lookup unavailable without an adapter', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('not a ref!'), 'c'), hi(T + 3 * MIN, t('1001'), 'd')]],
  ['input_exhausted_to_human', 'Exhausted attempts hand off to a person', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('bad ref?'), 'c'), hi(T + 3 * MIN, t('still bad?'), 'd')]],
  ['order_status_found', 'Adapter finds the verified order; lookup variables render', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('1001'), 'c')], { adapters: { order_status: { available: true, results: [found] } } }],
  ['order_status_not_found', 'No order matches the number plus phone/email', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('9999'), 'c')], { adapters: { order_status: { available: true, results: [{ outcome: 'not_found' }] } } }],
  ['order_status_error', 'Adapter error follows the error branch then hands off', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('1001'), 'c')], { adapters: { order_status: { available: true, results: [{ outcome: 'error' }] } } }],
  ['order_status_unavailable', 'Adapter not configured: follow unavailable', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('1001'), 'c')], { adapters: { order_status: { available: false } } }],
  ['order_status_bad_outcome_is_error', 'An unknown adapter outcome is treated as error', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('1001'), 'c')], { adapters: { order_status: { available: true, results: [{ outcome: 'exploded' }] } } }],
  ['order_found_then_menu_keeps_vars', 'Lookup outputs stay in session until it closes', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('1001'), 'c'), hi(T + 3 * MIN, t('menu'), 'd')], { adapters: { order_status: { available: true, results: [found] } } }],
  ['language_menu_selects_hindi', 'Choosing a language option switches all later messages', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('language'), 'b'), hi(T + 2 * MIN, pick('hi'), 'c'), hi(T + 3 * MIN, pick('faq'), 'd')]],
  ['profile_locale_hindi', 'A supported profile locale (hi_IN) selects Hindi', [hi(T, t('Hi'), 'a')], { context: { locale: 'hi_IN' } }],
  ['profile_locale_unsupported', 'An unsupported profile locale falls back to default_language', [hi(T, t('Bonjour'), 'a')], { context: { locale: 'fr_FR' } }],
  ['language_choice_persists_next_session', 'A customer-chosen language survives a closed session', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('language'), 'b'), hi(T + 2 * MIN, pick('hi'), 'c'), hi(T + 3 * MIN, pick('done'), 'd'), hi(T + 4 * MIN, t('Hello again'), 'e')]],
  ['handoff_within_hours', 'Handoff inside business hours reaches the human handler', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('help'), 'b')], { settings: { business_hours: hours } }],
  ['handoff_after_hours', 'Handoff outside business hours routes to handlers.after_hours', [hi(T + 8 * HOUR, t('Hi'), 'a'), hi(T + 8 * HOUR + MIN, t('human'), 'b')], { settings: { business_hours: hours } }],
  ['handoff_lunch_break', 'A gap between two ranges on the same day is after hours', [hi(T + 4 * 24 * HOUR + 2 * HOUR, t('Hi'), 'a'), hi(T + 4 * 24 * HOUR + 2 * HOUR + MIN, pick('help'), 'b')], { settings: { business_hours: hours } }],
  ['human_waiting_ignores_text', 'After handoff the bot stays silent', [hi(T, t('human'), 'a'), hi(T + MIN, t('hello?'), 'b')]],
  ['menu_keyword_mid_input', 'A global command interrupts an input step', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * MIN, t('MENU'), 'c')]],
  ['stop_confirmation_from_bundle', 'STOP sends the stop handler copy once, then suppresses', [hi(T, t('Hi'), 'a'), hi(T + MIN, t('STOP'), 'b')]],
  ['stop_confirmation_settings_override', 'A client STOP confirmation text overrides the bundle copy', [hi(T, t('stop'), 'a')], { settings: { stop_confirmation: 'You will not get more WhatsApp messages from us.' } }],
  ['stop_twice_single_confirmation', 'A second STOP sends nothing', [hi(T, t('Hi'), 'a'), hi(T + MIN, t('stop'), 'b'), hi(T + 2 * MIN, t('stop'), 'c')]],
  ['suppressed_ignores_text', 'Ordinary text after STOP is ignored', [hi(T, t('stop'), 'a'), hi(T + MIN, t('hello'), 'b'), hi(T + 2 * MIN, t('menu'), 'c')]],
  ['start_resubscribes', 'START re-subscribes with consent evidence and restarts at entry', [hi(T, t('stop'), 'a'), hi(T + MIN, t('START'), 'b')]],
  ['start_keyword_from_settings', 'Client START keywords replace the default', [hi(T, t('stop'), 'a'), hi(T + MIN, t('start'), 'b'), hi(T + 2 * MIN, t('resume'), 'c')], { settings: { start_keywords: ['resume'] } }],
  ['opt_in_bundle_keyword', 'A bundle opt_in alias also re-subscribes', [hi(T, t('stop'), 'a'), hi(T + MIN, t('Yes please'), 'b')], { bundle: 'opt_in' }],
  ['stop_hindi_keyword', 'A localized STOP alias confirms in the session language', [hi(T, t('Hi'), 'a'), hi(T + MIN, t('बंद'), 'b')], { context: { locale: 'hi' } }],
  ['stop_during_handoff', 'STOP works while a person owns the chat', [hi(T, t('human'), 'a'), hi(T + MIN, t('stop'), 'b')]],
  ['session_timeout_inbound', 'An inbound after the inactivity timeout runs handlers.timeout then restarts', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * HOUR, t('1001'), 'c')]],
  ['session_timeout_disabled', 'Timeout 0 keeps the session', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('order'), 'b'), hi(T + 2 * HOUR, t('1001'), 'c')], { settings: { session_timeout_minutes: 0 } }],
  ['sweep_session_timeout', 'Scheduled sweep times out an idle session; the next inbound is fresh', [hi(T, t('Hi'), 'a'), { at: T + 90 * MIN, sweep: true, token: 's' }, hi(T + 3 * HOUR, t('Hi again'), 'c')], { settings: { session_timeout_minutes: 30 } }],
  ['sweep_window_expired', 'Past 24 hours the sweep closes at handlers.expired and sends nothing', [hi(T, t('Hi'), 'a'), { at: T + 25 * HOUR, sweep: true, token: 's' }], { settings: { session_timeout_minutes: 0 } }],
  ['sweep_noop_when_recent', 'A sweep inside the timeout changes nothing', [hi(T, t('Hi'), 'a'), { at: T + 10 * MIN, sweep: true, token: 's' }]],
  ['delayed_webhook_expired', 'An inbound more than 24 hours old cannot be answered', [{ at: T - 25 * HOUR, now: T, token: 'a', inbound: t('Hi') }]],
  ['late_event_ignored', 'An event older than the last processed one changes nothing', [hi(T, t('Hi'), 'a'), hi(T - MIN, t('menu'), 'b')]],
  ['media_unsupported', 'Media routes to handlers.unsupported then the unknown menu', [hi(T, t('Hi'), 'a'), hi(T + MIN, { kind: 'unsupported', text: '[image]' }, 'b')]],
  ['runtime_variables_render', 'customer.first_name and store.name render', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('account'), 'b')], { context: { customer_first_name: 'Asha Rao' }, settings: { store_name: 'Northwind Sample' } }],
  ['runtime_store_name_from_profile', 'store.name falls back to the bundle profile name', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('account'), 'b')], { context: { customer_first_name: '  Ravi ' } }],
  ['runtime_variable_missing_to_human', 'A missing runtime value routes to human instead of sending a broken message', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('account'), 'b')]],
  ['decision_always_unavailable', 'Decision nodes follow unavailable in this release', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('billing'), 'b')]],
  ['closed_then_new_session', 'A message after closure starts a new session at entry', [hi(T, t('Hi'), 'a'), hi(T + MIN, pick('done'), 'b'), hi(T + 2 * MIN, t('Hi'), 'c')]],
];

const vectors = {
  format: 'agency-whatsapp-conversation-vectors/v1',
  runtime_profile: 'whatsapp/2',
  description: 'Golden conversations. Each step: inbound (or sweep) at `at` ms with choice token `token` → expected outgoing payloads, transitions, lookup requests and full conversation state. Empty {} and [] compare equal. A choice inbound with `option` is sent as `${state.choiceToken}:${index of option}`. Lookup requests are answered from adapters.order_status.results in order with continuation token `${token}_l${n}`.',
  defaults: { revision: 'vector', contact: '15550001111' },
  bundles: { base, opt_in: optIn },
  cases: [],
  validation_cases: [
    { id: 'base_valid', bundle: 'base', valid: true, patch: [] },
    { id: 'id_81_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'nodes', { id: 'faq' }, 'id'], value: 'f' + 'a'.repeat(80) }] },
    { id: 'id_80_ok_shape', bundle: 'base', valid: true, patch: [{ op: 'set', path: ['profile', 'facts', 1, 'id'], value: 'a'.repeat(80) }, { op: 'set', path: ['messages', { id: 'faq' }, 'fact_ids'], value: ['a'.repeat(80)] }, { op: 'set', path: ['messages', { id: 'faq' }, 'variables', 0, 'fact_id'], value: 'a'.repeat(80) }, { op: 'set', path: ['messages', 13, 'fact_ids'], value: ['a'.repeat(80)] }, { op: 'set', path: ['messages', 13, 'variables', 0, 'fact_id'], value: 'a'.repeat(80) }] },
    { id: 'auto_steps_51_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'max_auto_steps'], value: 51 }] },
    { id: 'auto_steps_50_ok', bundle: 'base', valid: true, patch: [{ op: 'set', path: ['graph', 'max_auto_steps'], value: 50 }] },
    { id: 'keyword_41_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'keywords', 'menu'], value: ['m'.repeat(41)] }] },
    { id: 'keyword_overlap_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'keywords', 'human'], value: ['MENU'] }] },
    { id: 'unknown_keyword_command_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'keywords', 'refund'], value: ['refund'] }] },
    { id: 'decision_without_unavailable_rejected', bundle: 'base', valid: false, patch: [{ op: 'delete', path: ['graph', 'nodes', { id: 'billing_check' }, 'outcomes', 'unavailable'] }] },
    { id: 'handoff_runtime_variable_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['messages', { id: 'human' }, 'body'], value: 'Hi {{first}}' }, { op: 'set', path: ['messages', { id: 'human' }, 'variables'], value: [{ name: 'first', source: 'runtime', runtime_key: 'customer.first_name', max_length: 40, sensitive: false }] }, { op: 'set', path: ['messages', { id: 'human' }, 'fact_ids'], value: [] }] },
    { id: 'order_lookup_missing_found_rejected', bundle: 'base', valid: false, patch: [{ op: 'delete', path: ['graph', 'nodes', { id: 'order_lookup' }, 'outcomes', 'found'] }] },
    { id: 'order_lookup_unknown_input_field_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'nodes', { id: 'order_lookup' }, 'inputs'], value: { order_number: 'nothing_captured' } }] },
    { id: 'unsupported_lookup_kind_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'nodes', { id: 'order_lookup' }, 'lookup'], value: 'refund' }] },
    { id: 'option_locale_unknown_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['graph', 'nodes', { id: 'language' }, 'options', 1, 'locale'], value: 'fr' }] },
    { id: 'meta_block_accepted', bundle: 'base', valid: true, patch: [{ op: 'set', path: ['meta'], value: { tenant: 'vector-demo', package_revision: 'sha256:' + '0'.repeat(64), agent: { name: 'whatsapp_agent', version: '2.0.0' }, generated_at: '2027-01-04T06:00:00.000Z', runtime_profile: 'whatsapp/2' } }] },
    { id: 'meta_bad_revision_rejected', bundle: 'base', valid: false, patch: [{ op: 'set', path: ['meta'], value: { package_revision: 'md5:abc' } }] },
  ],
};
for (const [id, description, steps, extra = {}] of cases) {
  const testCase = { id, description, bundle: extra.bundle ?? 'base', revision: 'vector', contact: '15550001111',
    settings: extra.settings ?? {}, context: extra.context ?? {}, adapters: extra.adapters ?? {}, steps };
  const observed = runConversationCase(vectors, testCase);
  testCase.steps = steps.map((s, i) => ({ ...s, expect: observed[i] }));
  vectors.cases.push(testCase);
}
const json = `${JSON.stringify(vectors, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== json) { console.error('conversation-vectors.json is stale; regenerate and review'); process.exit(1); }
  console.log(`conversation vectors current: ${vectors.cases.length} conversations, ${vectors.validation_cases.length} validation cases`);
} else {
  writeFileSync(target, json);
  console.log(`wrote ${vectors.cases.length} conversations and ${vectors.validation_cases.length} validation cases to ${target}`);
}
