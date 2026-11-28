import { existsSync } from 'node:fs';
import { read, safePath } from './files.mjs';
import { validateShape } from './schema.mjs';
import { runtimeProfile } from './runtime-profile.mjs';
import { checkRuntimeBundle } from './bundle.mjs';
export const artifacts = {
  profile: 'business-profile.json', knowledge: 'knowledge-base.json', plan: 'support-plan.json',
  workflow: 'workflows/chatbot.json', messages: 'messages/catalogue.json',
  templates: 'templates/catalogue.json', admin: 'admin/contract.json', scenarios: 'tests/scenarios.json'
};
export const families = Object.keys(artifacts);
export function loadPackage(root, selected = families) {
  const data = {}, findings = [];
  for (const name of selected) {
    try {
      const file = safePath(root, artifacts[name]);
      if (!existsSync(file)) { findings.push({ code: 'MISSING', file: artifacts[name], message: 'Required artifact is missing' }); continue; }
      data[name] = read(file);
      findings.push(...validateShape(name, data[name]));
    } catch (error) { findings.push({ code: 'JSON', file: artifacts[name], message: error.message }); }
  }
  return { data, findings };
}
export const targetsOf = node => [...(node.next ? [node.next] : []),
  ...(node.options ?? []).map(o => o.to), ...Object.values(node.outcomes ?? {})];
export function validatePackage(root, selected = families) {
  const { data: d, findings } = loadPackage(root, selected);
  if (findings.length) return { ok: false, findings, data: d };
  const add = (code, file, message) => findings.push({ code, file, message });
  const unique = (items, key, file) => {
    const seen = new Set();
    for (const item of items) { const value = key(item); if (seen.has(value)) add('DUPLICATE', file, value); seen.add(value); }
  };
  const p = d.profile, k = d.knowledge, plan = d.plan, g = d.workflow;
  const profile = runtimeProfile();
  const idPattern = new RegExp(profile.limits.id_pattern);
  const facts = new Map((p?.facts ?? []).map(x => [x.id, x]));
  function factRefs(ids, file) {
    for (const id of ids) if (facts.get(id)?.status !== 'confirmed') add('FACT', file, `Fact ${id} is missing or unconfirmed`);
  }
  if (p) {
    unique(p.sources, x => x.id, 'profile.sources'); unique(p.facts, x => x.id, 'profile.facts');
    unique(p.languages, x => x, 'profile.languages');
    if (!p.languages.includes(p.default_language)) add('LOCALE', 'profile', 'Default language is not supported');
    try { new Intl.DateTimeFormat('en', { timeZone: p.support.timezone }); }
    catch { add('TIMEZONE', 'profile', 'Invalid IANA timezone'); }
    for (const source of p.sources) if (!Number.isFinite(Date.parse(source.captured_at))) add('DATE', 'profile', `Invalid capture time for ${source.id}`);
    for (const f of p.facts) {
      const source = p.sources.find(s => s.id === f.source_id);
      if (!source || !source.excerpt.includes(f.text)) add('EVIDENCE', 'profile', `Fact ${f.id} must quote a statement in its source excerpt`);
    }
    factRefs([p.support.contact_fact_id, ...(p.support.hours_fact_id ? [p.support.hours_fact_id] : [])], 'profile.support');
  }
  if (k) {
    unique(k.articles, x => x.id, 'knowledge');
    for (const a of k.articles) {
      if (a.status === 'confirmed') factRefs(a.fact_ids, `knowledge.${a.id}`);
      for (const locale of p.languages) if (!a.answer[locale]) add('LOCALE', 'knowledge', `${a.id} missing ${locale}`);
    }
  }
  if (plan) {
    unique(plan.intents, x => x.id, 'plan.intents'); unique(plan.capabilities, x => x.id, 'plan.capabilities');
    for (const cap of plan.capabilities) if (cap.requires_identity && !cap.identity_scope)
      add('IDENTITY', 'plan', `${cap.id} requires a bound identity scope`);
    for (const cap of plan.capabilities) if (cap.kind === 'identity_verification' && (!cap.identity_scope || cap.requires_identity))
      add('IDENTITY', 'plan', `${cap.id}: verification must grant a scope without requiring it first`);
    for (const intent of plan.intents) {
      for (const id of intent.knowledge_ids) if (!k.articles.some(a => a.id === id && a.status === 'confirmed'))
        add('KNOWLEDGE', 'plan', `${intent.id} cites missing/unconfirmed article ${id}`);
      for (const id of intent.capabilities) if (!plan.capabilities.some(c => c.id === id)) add('CAPABILITY', 'plan', `${intent.id}: ${id}`);
    }
  }
  if (g) {
    unique(g.nodes, x => x.id, 'workflow');
    const nodes = new Map(g.nodes.map(n => [n.id, n]));
    const refs = [g.entry, ...Object.values(g.handlers), ...g.nodes.flatMap(targetsOf)];
    for (const ref of refs) if (!nodes.has(ref)) add('EDGE', 'workflow', `Missing node ${ref}`);
    const allowed = { message: ['message_id','next'], menu: ['message_id','options'], input: ['message_id','capture','next','outcomes','max_attempts'],
      lookup: ['capability','outcomes'], decision: ['outcomes'], handoff: ['message_id'], end: ['message_id'] };
    const optional = { lookup: ['lookup','inputs'] };
    const captured = new Set(g.nodes.filter(n => n.type === 'input').map(n => n.capture?.field));
    for (const n of g.nodes) {
      for (const key of Object.keys(n)) if (!['id','type',...allowed[n.type],...(optional[n.type] ?? [])].includes(key)) add('NODE', 'workflow', `${n.id}: ${key} is invalid for ${n.type}`);
      for (const key of allowed[n.type]) if (!(key in n)) add('NODE', 'workflow', `${n.id}: missing ${key}`);
      if (!idPattern.test(n.id)) add('RUNTIME_LIMIT', 'workflow', `${n.id}: ids are 1–${profile.limits.id_length} lowercase characters`);
      for (const o of n.options ?? []) if (o.locale !== undefined && !p.languages.includes(o.locale)) add('LOCALE', 'workflow', `${n.id}.${o.id}: unknown locale ${o.locale}`);
      if (n.type === 'decision' && !n.outcomes?.unavailable) add('FAILURE_PATH', 'workflow', `${n.id}: decision nodes require unavailable (the runtime always follows it)`);
      if (n.options) unique(n.options, x => x.id, `workflow.${n.id}`);
      if (n.type === 'input' && (!n.outcomes.invalid || !n.outcomes.exhausted)) add('RETRY', 'workflow', `${n.id}: invalid and exhausted paths required`);
      if (n.type === 'input' && /pass(word|wd)|otp|\bpin\b|cvv|card|token|secret|verification_code/i.test(n.capture?.field ?? ''))
        add('PRIVACY', 'workflow', `${n.id}: never collect passwords, codes or payment details in chat`);
      if (n.type === 'lookup') {
        const cap = plan.capabilities.find(c => c.id === n.capability);
        if (!cap) add('CAPABILITY', 'workflow', `${n.id}: unknown capability`);
        for (const outcome of ['error','unavailable']) if (!n.outcomes[outcome]) add('FAILURE_PATH', 'workflow', `${n.id}: missing ${outcome}`);
        if (cap?.requires_identity && !n.outcomes.unauthorized) add('IDENTITY', 'workflow', `${n.id}: missing unauthorized path`);
        if (n.lookup !== undefined) {
          const spec = profile.lookups[n.lookup];
          if (!spec) add('RUNTIME_LOOKUP', 'workflow', `${n.id}: unsupported lookup ${n.lookup}`);
          else {
            for (const outcome of Object.keys(spec.outcomes)) if (!n.outcomes[outcome]) add('FAILURE_PATH', 'workflow', `${n.id}: ${n.lookup} requires ${outcome}`);
            for (const outcome of Object.keys(n.outcomes)) if (!(outcome in spec.outcomes)) add('RUNTIME_LOOKUP', 'workflow', `${n.id}: ${n.lookup} never returns ${outcome}`);
            for (const field of Object.values(n.inputs ?? {})) if (!captured.has(field)) add('RUNTIME_LOOKUP', 'workflow', `${n.id}: input ${field} is not captured by an input step`);
            if (!n.inputs?.order_number) add('RUNTIME_LOOKUP', 'workflow', `${n.id}: order_status needs inputs.order_number`);
            if (cap && cap.runtime_lookup !== n.lookup) add('RUNTIME_LOOKUP', 'workflow', `${n.id}: capability ${cap.id} must declare runtime_lookup ${n.lookup}`);
            if (cap?.requires_identity) add('IDENTITY', 'workflow', `${n.id}: the ${n.lookup} adapter verifies the customer itself; set requires_identity false`);
          }
        } else if (n.inputs) add('RUNTIME_LOOKUP', 'workflow', `${n.id}: inputs need a runtime lookup`);
      }
    }
    if (nodes.get(g.handlers.human)?.type !== 'handoff') add('HANDOFF', 'workflow', 'Human handler must stop bot automation');
    if (nodes.get(g.handlers.stop)?.type !== 'end') add('STOP', 'workflow', 'Stop handler must end the conversation');
    const words = Object.values(g.keywords).flat().map(x => x.trim().toLowerCase());
    if (new Set(words).size !== words.length) add('KEYWORDS', 'workflow', 'Global commands overlap');
    for (const word of words) if ([...word].length > profile.limits.keyword_length) add('RUNTIME_LIMIT', 'workflow', `Keyword "${word}" exceeds ${profile.limits.keyword_length} characters`);
    if (g.max_auto_steps > profile.limits.max_auto_steps.max) add('RUNTIME_LIMIT', 'workflow', `max_auto_steps exceeds ${profile.limits.max_auto_steps.max}`);
    // Every node must be reachable from the entry or a global handler.
    const reachable = new Set();
    function visit(id) { if (reachable.has(id) || !nodes.has(id)) return; reachable.add(id); targetsOf(nodes.get(id)).forEach(visit); }
    [g.entry, ...Object.values(g.handlers)].forEach(visit);
    for (const n of g.nodes) if (!reachable.has(n.id)) add('UNREACHABLE', 'workflow', n.id);
    // Reject any automatic cycle, including cycles with an optional escape route.
    function auto(id, path = new Set()) {
      const n = nodes.get(id); if (!n || !['message','lookup','decision'].includes(n.type)) return;
      if (path.has(id)) { add('AUTO_CYCLE', 'workflow', id); return; }
      const next = new Set(path); next.add(id); targetsOf(n).forEach(to => auto(to, next));
    }
    g.nodes.forEach(n => auto(n.id));
    // A customer's ordinary branch must offer a way to terminate or reach a person.
    for (const start of g.nodes) {
      const seen = new Set(), queue = [start.id]; let escape = false;
      while (queue.length) { const n = nodes.get(queue.shift()); if (!n || seen.has(n.id)) continue;
        seen.add(n.id); if (['handoff','end'].includes(n.type)) escape = true; queue.push(...targetsOf(n)); }
      if (!escape) add('DEAD_END', 'workflow', `${start.id} cannot reach handoff or closure`);
    }
    for (const intent of plan.intents.filter(i => i.status === 'included')) if (!reachable.has(intent.entry_node)) add('COVERAGE', 'plan', `${intent.id}: missing entry`);
  }
  const checkVariables = (item, file) => {
    unique(item.variables, v => v.name, file);
    factRefs(item.fact_ids, file);
    const vars = new Map(item.variables.map(v => [v.name, v]));
    const placeholders = [...item.body.matchAll(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g)].map(m => m[1]);
    if (item.body.replace(/\{\{\s*[a-z][a-z0-9_]*\s*\}\}/g, '').match(/[{}]/)) add('PLACEHOLDER', file, 'Malformed placeholder');
    for (const name of placeholders) if (!vars.has(name)) add('VARIABLE', file, `Undeclared ${name}`);
    for (const v of item.variables) {
      if (!placeholders.includes(v.name)) add('VARIABLE', file, `Unused ${v.name}`);
      if (v.sensitive) add('PRIVACY', file, `${v.name}: sensitive output variables are not supported`);
      if (v.source === 'fact') {
        factRefs([v.fact_id], file);
        if (v.runtime_key) add('VARIABLE', file, `${v.name}: fact variable has runtime key`);
        if (!item.fact_ids.includes(v.fact_id)) add('FACT', file, `${v.name}: fact must be cited`);
        if (facts.get(v.fact_id)?.text !== v.example) add('EXAMPLE', file, `${v.name}: example differs from fact`);
      } else if (!v.runtime_key || v.fact_id) add('VARIABLE', file, `${v.name}: runtime key required; fact id forbidden`);
      else if (!profile.runtime_variables.keys.includes(v.runtime_key)) add('RUNTIME_VARIABLE', file, `${v.name}: ${v.runtime_key} is not a runtime variable (${profile.runtime_variables.keys.join(', ')})`);
      if ([...v.example].length > v.max_length) add('VARIABLE', file, `${v.name}: example exceeds bound`);
    }
    const expanded = item.body.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, name) => 'x'.repeat(vars.get(name)?.max_length ?? 0));
    const limit = item.kind === 'text' ? 4096 : 1024;
    if ([...expanded].length > limit) add('LENGTH', file, `Expanded body exceeds ${limit}`);
  };
  if (d.messages) {
    unique(d.messages.messages, m => `${m.id}:${m.locale}`, 'messages');
    for (const m of d.messages.messages) {
      const file = `messages.${m.id}.${m.locale}`; checkVariables(m, file);
      if (!p.languages.includes(m.locale)) add('LOCALE', file, 'Undeclared locale');
      const labels = Object.entries(m.labels), limit = m.kind === 'buttons' ? 3 : m.kind === 'list' ? 10 : 0;
      if (labels.length > limit || (m.kind !== 'text' && !labels.length)) add('CHOICES', file, `Expected 1–${limit} options for interactive messages; 0 for text`);
      if (m.kind === 'list' && !m.list_button) add('LIST', file, 'Missing list button');
      if (m.kind !== 'list' && m.list_button) add('LIST', file, 'List button on non-list message');
      unique(labels, x => x[1], file);
      for (const [id, text] of labels) {
        if (!idPattern.test(id)) add('CHOICE_ID', file, id);
        if (!text.trim() || text.includes('{{') || [...text].length > (m.kind === 'buttons' ? 20 : 24)) add('LABEL', file, id);
      }
    }
    for (const node of g.nodes.filter(n => n.message_id)) for (const locale of p.languages) {
      const m = d.messages.messages.find(m => m.id === node.message_id && m.locale === locale);
      if (!m) { add('COPY', 'messages', `${node.id} missing ${locale}`); continue; }
      const expected = (node.options ?? []).map(o => o.id).sort();
      if (JSON.stringify(expected) !== JSON.stringify(Object.keys(m.labels).sort())) add('CHOICE_MAPPING', 'messages', node.id);
      if ((node.type === 'menu') !== (m.kind !== 'text')) add('MESSAGE_KIND', 'messages', node.id);
      if (node.type === 'handoff' && m.variables.some(v => v.source !== 'fact')) add('HANDOFF', 'messages', `${node.id}.${locale}: handoff copy may use only literal text and confirmed facts`);
    }
  }
  if (d.templates) {
    unique(d.templates.templates, t => `${t.name}:${t.locale}`, 'templates');
    unique(d.templates.templates, t => `${t.id}:${t.locale}`, 'templates');
    for (const t of d.templates.templates) {
      checkVariables(t, `templates.${t.id}`);
      if (!p.languages.includes(t.locale)) add('LOCALE', 'templates', t.id);
      if (!g.nodes.some(n => n.id === t.resume_node)) add('EDGE', 'templates', t.id);
      if (!t.consent_required) add('CONSENT', 'templates', `${t.id}: outbound templates must be gated on permission`);
    }
  }
  if (d.admin) {
    const a = d.admin;
    for (const key of ['tenant_id','conversation_id']) if (!a.tenant_keys.includes(key)) add('TENANCY', 'admin', `Missing ${key}`);
    const requiredEntities = {
      conversation: ['tenant_id','conversation_id','contact_id','status','assigned_to','workflow_version','current_node','last_customer_message_at'],
      message: ['tenant_id','conversation_id','message_id','provider_message_id','direction','actor','body_redacted','occurred_at','received_at','delivery_status','reply_to_message_id'],
      query: ['tenant_id','conversation_id','query_id','intent_id','status','resolution','assigned_to'],
      event: ['tenant_id','conversation_id','event_id','type','actor','occurred_at','payload_redacted']
    };
    unique(a.entities, e => e.name, 'admin.entities'); unique(a.roles, r => r.name, 'admin.roles');
    for (const [name, fields] of Object.entries(requiredEntities)) for (const field of fields)
      if (!a.entities.find(e => e.name === name)?.fields.includes(field)) add('HISTORY', 'admin', `${name}.${field}`);
    for (const event of ['message.received','message.sent','message.status','query.opened','query.resolved','conversation.assigned','handoff.started','handoff.ended','consent.changed','data.deleted'])
      if (!a.events.includes(event)) add('HISTORY', 'admin.events', event);
    for (const control of ['tenant_isolation','role_access','bot_pause_on_handoff','webhook_deduplication','out_of_order_statuses','redaction','export','erasure','audit_log','session_window','workflow_version_pin','identity_scope_binding'])
      if (!a.controls.includes(control)) add('CONTROL', 'admin', control);
    if (a.retention.status === 'confirmed') {
      factRefs([a.retention.source_fact_id], 'admin.retention');
      if (!a.retention.days) add('RETENTION', 'admin', 'Confirmed retention needs days');
    } else if (a.retention.days || a.retention.source_fact_id) add('RETENTION', 'admin', 'Unconfirmed retention cannot set a duration');
  }
  if (d.scenarios) {
    unique(d.scenarios.cases, c => c.id, 'scenarios');
    for (const test of d.scenarios.cases) {
      if (!g.nodes.some(n => n.id === test.expected_node)) add('TEST', 'scenarios', `${test.id}: unknown expected node`);
      if (test.intent_id && !plan.intents.some(i => i.id === test.intent_id)) add('TEST', 'scenarios', `${test.id}: unknown intent`);
      const intent = plan.intents.find(i => i.id === test.intent_id);
      if (intent && !(test.expected_visited ?? []).includes(intent.entry_node)) add('COVERAGE', 'scenarios', `${test.id}: assert visitation of ${intent.entry_node}`);
      for (const event of test.events) {
        if (['text','choice'].includes(event.kind) && !event.value) add('TEST', 'scenarios', `${test.id}: ${event.kind} needs value`);
      }
      for (const [node, outcome] of Object.entries(test.mocks)) {
        const lookup = g.nodes.find(n => n.id === node && n.type === 'lookup');
        if (!lookup) add('MOCK', 'scenarios', `${test.id}: ${node}`);
        else if (!lookup.lookup && outcome !== 'unavailable') add('MOCK', 'scenarios', `${test.id}: ${node} has no runtime adapter, so it is always unavailable`);
      }
    }
    for (const intent of plan.intents.filter(i => i.status === 'included')) if (!d.scenarios.cases.some(c => c.intent_id === intent.id)) add('COVERAGE', 'scenarios', intent.id);
  }
  // Runtime-profile check: the exported bundle must pass the plugins' own validator.
  if (!findings.length && selected.length === families.length) findings.push(...checkRuntimeBundle(d));
  return { ok: !findings.length, findings, data: d };
}
