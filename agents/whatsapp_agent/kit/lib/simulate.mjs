// Local authoring simulator. Never contacts a provider or a client application.
export function simulate(data, test, locale = data.profile.default_language) {
  const graph = data.workflow, nodes = new Map(graph.nodes.map(n => [n.id, n]));
  let current = graph.entry, status = 'waiting', suppressed = false;
  const visited = [], transcript = [], attempts = {}, identity = new Set();
  const captured = {}; const failures = [];
  const message = node => {
    if (!node.message_id || suppressed) return;
    const copy = data.messages.messages.find(m => m.id === node.message_id && m.locale === locale);
    if (!copy) throw new Error(`Missing message ${node.message_id}:${locale}`);
    // Preview examples only; do not display captured input or claim this is real account data.
    const vars = new Map(copy.variables.map(v => [v.name, v.example]));
    const body = copy.body.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, key) => vars.get(key));
    transcript.push({ actor: 'bot', node: node.id, body, labels: copy.labels, synthetic: true });
  };
  function advance() {
    for (let step = 0; step < graph.max_auto_steps; step++) {
      const n = nodes.get(current); if (!n) throw new Error(`Missing node ${current}`);
      visited.push(n.id); message(n);
      if (n.type === 'handoff') { status = suppressed ? 'suppressed' : 'handed_off'; return; }
      if (n.type === 'end') { status = suppressed ? 'suppressed' : 'closed'; return; }
      if (n.type === 'message') { current = n.next; continue; }
      if (n.type === 'lookup') {
        const cap = data.plan.capabilities.find(c => c.id === n.capability);
        let outcome;
        if (cap.requires_identity && !identity.has(cap.identity_scope)) outcome = 'unauthorized';
        else outcome = test.mocks[n.id] ?? 'unavailable';
        if (!n.outcomes[outcome]) throw new Error(`Unknown mock outcome ${outcome} at ${n.id}`);
        if (cap.kind === 'identity_verification' && outcome === 'verified') {
          if (!cap.identity_scope) throw new Error('Identity verification requires a scope');
          identity.add(cap.identity_scope);
        }
        transcript.push({ actor: 'system', node: n.id, capability: cap.id, outcome, synthetic: true });
        current = n.outcomes[outcome]; continue;
      }
      status = 'waiting'; return;
    }
    throw new Error('Automatic step budget exhausted');
  }
  advance();
  for (const event of test.events) {
    transcript.push({ actor: 'customer', kind: event.kind, value: event.kind === 'text' ? '[redacted fixture input]' : event.value, synthetic: true });
    const word = event.kind === 'text' ? event.value?.trim().toLocaleLowerCase() : '';
    const command = Object.entries(graph.keywords).find(([, words]) => words.some(w => w.trim().toLocaleLowerCase() === word))?.[0];
    if (command === 'stop') { current = graph.handlers.stop; identity.clear(); advance(); continue; }
    if (status !== 'waiting') continue; // Human owns a transferred conversation; closed threads need a new session.
    if (event.kind === 'expired') { identity.clear(); suppressed = true; current = graph.handlers.expired; advance(); continue; }
    if (['timeout','after_hours','unsupported'].includes(event.kind)) { current = graph.handlers[event.kind]; advance(); continue; }
    if (command) { current = graph.handlers[command]; advance(); continue; }
    const n = nodes.get(current);
    if (event.kind === 'choice' && n.type === 'menu') {
      const choice = (!event.node || event.node === n.id) && n.options.find(o => o.id === event.value);
      current = choice ? choice.to : graph.handlers.unknown;
    } else if (event.kind === 'text' && n.type === 'input') {
      const value = event.value?.trim() ?? '', field = n.capture;
      const valid = value.length > 0 && [...value].length <= field.max_length &&
        (field.validation !== 'reference' || /^[a-zA-Z0-9_-]+$/.test(value));
      if (valid) { identity.clear(); captured[field.field] = '[redacted]'; current = n.next; }
      else { attempts[n.id] = (attempts[n.id] ?? 0) + 1;
        current = attempts[n.id] >= n.max_attempts ? n.outcomes.exhausted : n.outcomes.invalid; }
    } else if (event.kind === 'outcome' && n.type === 'decision') {
      if (!n.outcomes[event.value]) throw new Error(`Unknown decision outcome ${event.value}`);
      current = n.outcomes[event.value];
    } else current = graph.handlers.unknown;
    advance();
  }
  if (test.expected_node !== current) failures.push(`expected node ${test.expected_node}, got ${current}`);
  if (test.expected_status !== status) failures.push(`expected status ${test.expected_status}, got ${status}`);
  for (const id of test.expected_visited ?? []) if (!visited.includes(id)) failures.push(`did not visit ${id}`);
  return { id: test.id, locale, ok: !failures.length, failures, current_node: current, status, visited, transcript };
}
export function simulateAll(data) {
  return data.profile.languages.flatMap(locale => data.scenarios.cases.map(test => simulate(data, test, locale)));
}
