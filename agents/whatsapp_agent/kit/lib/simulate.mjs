// Local authoring simulator. It runs the authored scenarios through the reference runtime engine
// (runtime-engine.mjs, byte-identical to the Shopify engine and vector-equivalent to the PHP one),
// so a passing simulation means the plugins behave the same way. It never contacts a provider.
import {
  advanceWhatsAppChatbotConversation, expireIdleWhatsAppChatbotConversation, normalizeWhatsAppRuntimeSettings,
} from './runtime-engine.mjs';
import { buildRuntimeBundle } from './bundle.mjs';

export const SIMULATION_START = 1799042400000; // fixed clock: deterministic transcripts
const STEP = 60_000;
const statusOf = { bot_active: 'waiting', waiting_for_human: 'handed_off', closed: 'closed', suppressed: 'suppressed', human_active: 'handed_off' };
const markers = new Set(['opted_out', 'opted_in', 'timeout', 'expired']);
const SYNTHETIC_ORDER = { 'order.number': '#SYNTHETIC-1', 'order.status': 'synthetic status', 'order.fulfillment_status': 'synthetic fulfillment', 'order.tracking_url': 'https://example.invalid/synthetic-tracking' };
const CONTACT = '15550000000';

/**
 * Run one scenario in one locale. The conversation opens with a synthetic greeting so the
 * customer starts at the entry prompt, like the old authoring simulator did.
 * Event kinds: text, choice (option id; a `node` that is not the current prompt sends a stale token),
 * unsupported (media), after_hours (closed business hours, then the human keyword),
 * timeout (inactivity sweep), expired (24-hour window sweep).
 */
export function simulate(data, test, locale = data.profile.default_language, bundle = buildRuntimeBundle(data, { meta: false })) {
  const failures = [], transcript = [], visited = [];
  let settings = normalizeWhatsAppRuntimeSettings({ ...(test.settings ?? {}) });
  const context = { locale, ...(test.context ?? {}) };
  const lookupNodes = bundle.graph.nodes.filter(n => n.type === 'lookup' && n.lookup);
  const available = lookupNodes.some(n => test.mocks?.[n.id] && test.mocks[n.id] !== 'unavailable');
  let state = null, now = SIMULATION_START, token = 0;
  const nodes = new Map(bundle.graph.nodes.map(n => [n.id, n]));
  const options = () => ({ revision: 'simulation', token: `sim${token++}`, now, settings, context, lookups: { order_status: available }, contact: CONTACT });
  const record = r => {
    for (const id of r.transitions) if (!markers.has(id) || nodes.has(id)) visited.push(id);
    for (const o of r.outgoing) transcript.push({ actor: 'bot', node: o.node, body: o.body,
      labels: o.payload.interactive ? (o.payload.interactive.action.buttons?.map(b => b.reply.title) ?? o.payload.interactive.action.sections[0].rows.map(x => x.title)) : [],
      ...(o.purpose ? { purpose: o.purpose } : {}), synthetic: true });
  };
  const turn = (event, opts = options()) => {
    let r = advanceWhatsAppChatbotConversation(bundle, state, { contact: CONTACT, timestamp: now, ...event }, opts);
    record(r);
    while (r.lookup) {
      const outcome = test.mocks?.[r.lookup.node] ?? 'error';
      transcript.push({ actor: 'system', node: r.lookup.node, lookup: r.lookup.lookup, outcome, synthetic: true });
      r = advanceWhatsAppChatbotConversation(bundle, r.conversation,
        { kind: 'lookup_result', outcome, values: outcome === 'found' ? SYNTHETIC_ORDER : {}, contact: CONTACT, timestamp: now },
        { ...opts, token: `${opts.token}_l` });
      record(r);
    }
    state = r.conversation;
  };
  const sweep = () => { const r = expireIdleWhatsAppChatbotConversation(bundle, state, options()); record(r); state = r.conversation; };
  try {
    turn({ kind: 'text', text: 'hi' });
    for (const event of test.events) {
      now += STEP;
      transcript.push({ actor: ['timeout', 'expired'].includes(event.kind) ? 'system' : 'customer', kind: event.kind,
        value: event.kind === 'text' ? '[redacted fixture input]' : event.value ?? null, synthetic: true });
      if (event.kind === 'text') turn({ kind: 'text', text: event.value });
      else if (event.kind === 'choice') {
        const node = nodes.get(state?.node);
        const index = node?.type === 'menu' && (!event.node || event.node === node.id) ? node.options.findIndex(o => o.id === event.value) : -1;
        turn({ kind: 'choice', choice: index >= 0 ? `${state.choiceToken}:${index}` : 'stale_0:0' });
      } else if (event.kind === 'unsupported') turn({ kind: 'unsupported', text: '[media]' });
      else if (event.kind === 'after_hours') {
        settings = normalizeWhatsAppRuntimeSettings({ ...settings, business_hours: { timezone: 'UTC', weekly: {} } });
        turn({ kind: 'text', text: bundle.graph.keywords.human[0] });
      } else if (event.kind === 'timeout') { now += Math.max(settings.session_timeout_minutes, 1) * STEP + STEP; sweep(); }
      else if (event.kind === 'expired') { now += 25 * 3_600_000; sweep(); }
    }
  } catch (error) { failures.push(`runtime error: ${error.message}`); }
  const current = state?.node ?? null, status = state ? statusOf[state.status] : null;
  if (!failures.length) {
    if (test.expected_node !== current) failures.push(`expected node ${test.expected_node}, got ${current}`);
    if (test.expected_status !== status) failures.push(`expected status ${test.expected_status}, got ${status}`);
    for (const id of test.expected_visited ?? []) if (!visited.includes(id)) failures.push(`did not visit ${id}`);
  }
  return { id: test.id, locale, ok: !failures.length, failures, current_node: current, status, visited, transcript };
}
export function simulateAll(data) {
  const bundle = buildRuntimeBundle(data, { meta: false });
  return data.profile.languages.flatMap(locale => data.scenarios.cases.map(test => simulate(data, test, locale, bundle)));
}
