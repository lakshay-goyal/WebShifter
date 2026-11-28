// Golden conversation vector runner (agents/contracts/whatsapp/conversation-vectors.json).
// The same algorithm is implemented by the Shopify and PHP vector tests; keep them in step.
import * as reference from './runtime-engine.mjs';

const clone = value => JSON.parse(JSON.stringify(value));

/** Apply {op:'set'|'delete', path:[key|index|{id}], value} edits to a bundle copy. */
export function applyVectorPatch(bundle, patch = []) {
  const out = clone(bundle);
  for (const edit of patch) {
    let cursor = out;
    const path = edit.path;
    for (let i = 0; i < path.length - 1; i++) cursor = step(cursor, path[i]);
    const last = path[path.length - 1];
    const key = typeof last === 'object' ? cursor.findIndex(x => x.id === last.id) : last;
    if (edit.op === 'delete') { if (Array.isArray(cursor)) cursor.splice(key, 1); else delete cursor[key]; }
    else cursor[key] = clone(edit.value);
  }
  return out;
}
function step(cursor, key) {
  if (key && typeof key === 'object') return cursor.find(x => x.id === key.id);
  return cursor[key];
}

/** Treat {} and [] alike so JSON from PHP arrays compares with JS objects. */
export function canonicalVectorValue(value) {
  if (Array.isArray(value)) return value.length ? value.map(canonicalVectorValue) : [];
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter(k => value[k] !== undefined).sort();
    if (!keys.length) return [];
    return Object.fromEntries(keys.map(k => [k, canonicalVectorValue(value[k])]));
  }
  return value;
}

export function vectorBundle(vectors, testCase) {
  return applyVectorPatch(vectors.bundles[testCase.bundle], testCase.patch);
}

/** Run one conversation case and return the observed result of each step. */
export function runConversationCase(vectors, testCase, engine = reference) {
  const bundle = engine.validateWhatsAppChatbotWorkflowPackage(vectorBundle(vectors, testCase));
  const results = (testCase.adapters?.order_status?.results ?? []).map(clone);
  const available = testCase.adapters?.order_status?.available === true;
  let state = testCase.initial_state ? clone(testCase.initial_state) : null;
  const observed = [];
  for (const s of testCase.steps) {
    const options = {
      revision: testCase.revision ?? 'vector', token: s.token, now: s.now ?? s.at,
      settings: testCase.settings ?? {}, context: testCase.context ?? {},
      lookups: { order_status: available }, contact: testCase.contact,
    };
    let r;
    if (s.sweep) r = engine.expireIdleWhatsAppChatbotConversation(bundle, state, options);
    else {
      const inbound = { ...s.inbound };
      if (inbound.kind === 'choice' && inbound.option) {
        const node = bundle.graph.nodes.find(n => n.id === state.node);
        const index = node.options.findIndex(o => o.id === inbound.option);
        inbound.choice = `${state.choiceToken}:${index}`;
        delete inbound.option;
      }
      r = engine.advanceWhatsAppChatbotConversation(bundle, state, { ...inbound, contact: testCase.contact, timestamp: s.at }, options);
    }
    const outgoing = [...r.outgoing], transitions = [...r.transitions], lookups = [];
    while (r.lookup) {
      lookups.push(r.lookup);
      const answer = results.shift() ?? { outcome: 'error' };
      r = engine.advanceWhatsAppChatbotConversation(bundle, r.conversation,
        { kind: 'lookup_result', outcome: answer.outcome, values: answer.values ?? {}, contact: testCase.contact, timestamp: s.at },
        { ...options, token: `${s.token}_l${lookups.length}` });
      outgoing.push(...r.outgoing); transitions.push(...r.transitions);
    }
    state = r.conversation;
    observed.push({ outgoing, transitions, lookups, state });
  }
  return observed;
}

/** Compare a case with its golden expectation; returns a list of readable differences. */
export function checkConversationCase(vectors, testCase, engine = reference) {
  const failures = [];
  let observed;
  try { observed = runConversationCase(vectors, testCase, engine); }
  catch (error) { return [`${testCase.id}: threw ${error.message}`]; }
  testCase.steps.forEach((s, i) => {
    for (const key of ['outgoing', 'transitions', 'lookups', 'state']) {
      const want = JSON.stringify(canonicalVectorValue(s.expect[key]));
      const got = JSON.stringify(canonicalVectorValue(observed[i][key]));
      if (want !== got) failures.push(`${testCase.id} step ${i + 1} ${key}: expected ${want} got ${got}`);
    }
  });
  return failures;
}

export function checkValidationCase(vectors, testCase, engine = reference) {
  const bundle = applyVectorPatch(vectors.bundles[testCase.bundle], testCase.patch);
  let accepted = true;
  try { engine.validateWhatsAppChatbotWorkflowPackage(bundle); } catch { accepted = false; }
  return accepted === testCase.valid ? [] : [`${testCase.id}: expected ${testCase.valid ? 'valid' : 'rejected'}`];
}

export function checkAllVectors(vectors, engine = reference) {
  return [
    ...vectors.cases.flatMap(c => checkConversationCase(vectors, c, engine)),
    ...vectors.validation_cases.flatMap(c => checkValidationCase(vectors, c, engine)),
  ];
}
