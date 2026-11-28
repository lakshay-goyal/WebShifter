// Runtime-profile rule family (RT-01 … RT-20): checks canonical workflows and their compiled templates against the
// machine-readable plugin runtime profile in agents/contracts/email/runtime-profile.v2.json. A package that passes
// imports into both agency plugin runtimes (Shopify app and WordPress module) and can render at send time.
// Pure: reads only. Rule IDs are documented in skills/email-workflow-generator/references/validation-rules.md.
import fs from 'node:fs';
import path from 'node:path';
import { WORKSPACE_DIR } from './paths.mjs';
import { finding } from './findings.mjs';
import { renderRuntimeTemplate, OUTPUT_RE, LOOP_ITEM_FIELDS } from './runtime-render.mjs';

export const RUNTIME_PROFILE_FILE = path.resolve(WORKSPACE_DIR, '..', 'contracts', 'email', 'runtime-profile.v2.json');
let cached = null;
/** The runtime profile. EMAILKIT_RUNTIME_PROFILE overrides the file (tests). */
export function loadRuntimeProfile() {
  const file = process.env.EMAILKIT_RUNTIME_PROFILE ? path.resolve(process.env.EMAILKIT_RUNTIME_PROFILE) : RUNTIME_PROFILE_FILE;
  if (cached?.file === file) return cached.profile;
  if (!fs.existsSync(file)) throw new Error(`Runtime profile not found: ${file}`);
  cached = { file, profile: JSON.parse(fs.readFileSync(file, 'utf8')) };
  return cached.profile;
}

/** Trigger events the runtime can execute. */
export const runtimeTriggers = (profile = loadRuntimeProfile()) => Object.keys(profile.triggers);

const OWNER = 'email-workflow-generator';
const fingerprint = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const get = (obj, dotted) => dotted.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
const substitute = (value, scope) => JSON.parse(JSON.stringify(value).replaceAll('{scope}', scope));

function durationSeconds(profile, value) {
  const m = new RegExp(profile.limits.duration_pattern).exec(String(value ?? ''));
  if (!m) return 0;
  const s = Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
  return s >= profile.limits.wait_min_seconds && s <= profile.limits.wait_max_seconds ? s : 0;
}

/** Built-in variables the runtime supplies for a trigger: path → { guaranteed, type? }. */
export function builtinsFor(event, profile = loadRuntimeProfile()) {
  return { ...profile.variables.global, ...(profile.variables.by_trigger[event] ?? {}) };
}

/** Placeholder references in a template, with loop context. */
export function templateRefs(text) {
  const refs = [];
  const src = String(text ?? '');
  const loops = [...src.matchAll(/\{%\s*for\s+item\s+in\s+([a-z_]+\.line_items)[^%]*%\}([\s\S]*?)\{%\s*endfor\s*%\}/g)];
  const inLoop = (index) => loops.find((l) => index > l.index && index < l.index + l[0].length);
  for (const m of src.matchAll(OUTPUT_RE)) {
    const loop = inLoop(m.index);
    refs.push({ path: m[1], filter: m[2]?.startsWith('date') ? 'date' : m[2] ?? null, hasDefault: m[4] !== undefined, loopSource: loop?.[1] ?? null, raw: m[0] });
  }
  for (const l of loops) refs.push({ path: l[1], filter: null, hasDefault: false, loopSource: null, raw: l[0].slice(0, 60), isLoopSource: true });
  return refs;
}

/** Dummy values so syntax can be checked by actually rendering with the runtime renderer. */
function dummyValues(declared) {
  const values = { 'store.timezone': 'UTC', 'store.currency': 'USD' };
  for (const p of declared) values[p] = /url$/.test(p) ? 'https://example.invalid/x' : /(price|total|amount)/.test(p) ? '1.00' : /(_at|date)$/.test(p) ? '2026-01-01' : /currency$/.test(p) ? 'USD' : 'x';
  for (const p of declared.filter((x) => x.endsWith('.line_items'))) values[p] = [{ title: 'x', variant_title: 'x', quantity: '1', price: '1.00', image_url: 'https://example.invalid/i', url: 'https://example.invalid/p' }];
  return values;
}

/**
 * @param {{ workflows: {rel:string, wf:object}[], emails: Record<string, {subject:string, html:string, text:string, artifact?:string}>, bundleBytes?: number }} input
 * @returns {object[]} findings (area integration; critical = the plugin import or send-time render would fail)
 */
export function checkRuntimeCompatibility({ workflows, emails, bundleBytes }, profile = loadRuntimeProfile()) {
  const out = [];
  const L = profile.limits;
  const idRe = new RegExp(L.id_pattern);
  const pathRe = new RegExp(L.variable_path_pattern);
  const pkg = (check, message, recommended_fix) => out.push(finding({ check, severity: 'critical', area: 'integration', artifact: 'workflows', message, recommended_fix, owner_skill: OWNER }));
  if (workflows.length > L.workflows) pkg('RT-18', `${workflows.length} workflows; the runtime imports at most ${L.workflows}.`, 'Split the package.');
  if (Object.keys(emails).length > L.emails) pkg('RT-18', `${Object.keys(emails).length} emails; the runtime imports at most ${L.emails}.`, 'Split the package.');
  if (bundleBytes && bundleBytes > L.bundle_max_bytes) pkg('RT-18', `The bundle is ${bundleBytes} bytes; the runtime accepts at most ${L.bundle_max_bytes}.`, 'Reduce template size or split the package.');

  for (const { rel, wf } of workflows) {
    const add = (check, location, message, recommended_fix, severity = 'critical') => out.push(finding({ check, severity, area: 'integration', artifact: rel, location, message, recommended_fix, owner_skill: OWNER }));
    const event = wf.trigger?.event;
    const trig = profile.triggers[event];
    // RT-01 — the runtime executes the trigger.
    if (!trig) {
      add('RT-01', '/trigger/event', `Trigger "${event}" is not executed by the plugin runtime (${profile.profile}); the import is rejected.`, `Mark the scenario blocked_on_runtime in the plan at Gate 2 and do not export this workflow. Supported: ${runtimeTriggers(profile).join(', ')}.`);
      continue;
    }
    const scope = trig.scope;
    // RT-02 — fields the runtime does not implement.
    for (const field of profile.unsupported_fields) {
      const v = get(wf, field);
      if (v !== undefined && v !== null && !(Array.isArray(v) && !v.length)) add('RT-02', `/${field.replaceAll('.', '/')}`, `"${field}" is not supported by the runtime.`, 'Remove it; scope timing and volume in the brief (the runtime applies the global cap and quiet hours from client settings).');
    }
    if (wf.schema !== profile.bundle.workflow_schema || wf.schema_version !== profile.bundle.workflow_schema_version) add('RT-02', '/schema_version', `The runtime accepts ${profile.bundle.workflow_schema} ${profile.bundle.workflow_schema_version} only.`, 'Migrate the workflow.');
    if (!idRe.test(wf.workflow_id ?? '')) add('RT-02', '/workflow_id', `workflow_id "${wf.workflow_id}" does not match ${L.id_pattern}.`, 'Rename the workflow.');
    // RT-17 — legal class allowed for the trigger.
    if (!trig.legal_classes.includes(wf.legal_class)) add('RT-17', '/legal_class', `Trigger "${event}" runs only as ${trig.legal_classes.join(' or ')} in the runtime; this workflow is ${wf.legal_class}.`, 'Reclassify through the planner or choose another trigger.');
    // RT-03 — derivation.
    const der = wf.trigger?.derivation;
    if (der !== undefined) {
      if (!trig.derivation || typeof trig.derivation !== 'object') add('RT-03', '/trigger/derivation', `Trigger "${event}" takes no derivation block in the runtime${trig.derivation === 'inactivity' ? ' (abandonment uses the client inactivity setting)' : ''}.`, 'Remove trigger.derivation and describe the adapter behaviour in integration.notes.');
      else {
        const allowed = new Set([...profile.derivation_object.descriptive_keys, ...(trig.derivation.field ? [trig.derivation.field] : [])]);
        for (const k of Object.keys(der)) if (!allowed.has(k)) add('RT-03', `/trigger/derivation/${k}`, `Derivation key "${k}" is not understood by the runtime.`, `Use only ${[...allowed].join(', ')}.`);
      }
    }
    if (trig.derivation && typeof trig.derivation === 'object' && trig.derivation.required) {
      const n = der?.[trig.derivation.field];
      if (!Number.isInteger(n) || n < trig.derivation.min || n > trig.derivation.max) add('RT-03', `/trigger/derivation/${trig.derivation.field}`, `Trigger "${event}" needs trigger.derivation.${trig.derivation.field} as a whole number of days from ${trig.derivation.min} to ${trig.derivation.max}.`, `Set it from the evidenced ${trig.derivation.measure}; confirm the value at Gate 2.`);
    }
    // RT-04 — entry filter.
    if (wf.entry?.filter !== undefined) {
      const expected = trig.entry_filter ? substitute(profile.entry.entry_filters[trig.entry_filter], scope) : null;
      if (!expected || fingerprint(wf.entry.filter) !== fingerprint(expected)) add('RT-04', '/entry/filter', expected ? `The runtime accepts only the entry filter ${JSON.stringify(expected)} for "${event}".` : `Trigger "${event}" takes no entry filter in the runtime.`, 'Use exactly the supported filter or remove it.');
    }
    // RT-05 — exit conditions.
    (wf.exit_conditions ?? []).forEach((x, i) => {
      if (!trig.order_exit || fingerprint(x?.when) !== fingerprint(profile.exit_conditions.order_placed.when)) add('RT-05', `/exit_conditions/${i}`, trig.order_exit ? 'The runtime supports only the canonical order_placed exit (order.placed since trigger_time matching customer.id).' : `Trigger "${event}" takes no exit condition in the runtime.`, trig.order_exit ? `Use ${JSON.stringify(profile.exit_conditions.order_placed.when)}.` : 'Remove the exit condition; describe the need in integration.notes.');
    });
    // RT-06 — guards.
    const guards = wf.guard?.all;
    const allowedGuards = profile.guards.allowed.map((g) => `${g.fact}:${g.op}:${g.value}`);
    if (wf.guard && (!Array.isArray(guards) || Object.keys(wf.guard).some((k) => k !== profile.guards.shape))) add('RT-06', '/guard', 'The runtime accepts only a guard of the form { "all": [...] }.', 'Rewrite the guard as an all-list of the supported facts.');
    for (const [i, g] of (Array.isArray(guards) ? guards : []).entries()) if (!allowedGuards.includes(`${g?.fact}:${g?.op}:${g?.value}`)) add('RT-06', `/guard/all/${i}`, `Guard ${JSON.stringify(g)} is not supported by the runtime.`, `Use only ${allowedGuards.join(' and ')}.`);
    const facts = (Array.isArray(guards) ? guards : []).map((g) => g?.fact);
    if (wf.legal_class === 'commercial') for (const f of profile.guards.commercial_requires) if (!facts.includes(f)) add('RT-06', '/guard', `A commercial workflow needs the ${f} guard.`, 'Add it.');
    if (wf.legal_class === 'transactional') for (const f of profile.guards.transactional_forbids) if (facts.includes(f)) add('RT-06', '/guard', `A transactional workflow may not use the ${f} guard in the runtime.`, 'Remove it.');
    // RT-07 — suppression.
    const states = wf.suppression?.states ?? [];
    for (const s of states) if (!profile.suppression.states.includes(s)) add('RT-07', '/suppression/states', `Suppression state "${s}" is not supported.`, `Use ${profile.suppression.states.join(', ')}.`);
    if (wf.legal_class === 'transactional') for (const s of profile.suppression.transactional_forbids) if (states.includes(s)) add('RT-07', '/suppression/states', `A transactional workflow may not be suppressed by "${s}" in the runtime.`, 'Remove it.');
    // RT-08 — dedupe and re-entry.
    const dedupe = profile.entry.dedupe_key.replace('{scope}', scope);
    if (wf.entry?.dedupe_key !== undefined && wf.entry.dedupe_key !== dedupe) add('RT-08', '/entry/dedupe_key', `The runtime deduplicates "${event}" on ${dedupe}, not ${wf.entry.dedupe_key}.`, `Use ${dedupe} and declare it as a variable.`);
    if (wf.entry?.reentry?.policy !== undefined && !profile.entry.reentry_policies.includes(wf.entry.reentry.policy)) add('RT-08', '/entry/reentry/policy', `Re-entry policy "${wf.entry.reentry.policy}" is not supported.`, `Use ${profile.entry.reentry_policies.join(', ')}.`);
    if (wf.entry?.reentry?.scope !== undefined && !trig.reentry_scopes.includes(wf.entry.reentry.scope)) add('RT-08', '/entry/reentry/scope', `Re-entry scope "${wf.entry.reentry.scope}" is not supported for "${event}".`, `Use ${trig.reentry_scopes.join(' or ')}.`);
    // RT-09 — error policy.
    if (wf.error_handling !== undefined) {
      const expected = substitute(profile.error_policy.error_handling, scope);
      const actual = structuredClone(wf.error_handling);
      if (!actual.late_wake) delete expected.late_wake;
      if (fingerprint(actual) !== fingerprint(expected)) add('RT-09', '/error_handling', `The runtime enforces exactly ${JSON.stringify(expected)}.`, 'Copy the runtime error policy (late_wake.then must be "exit"; the idempotency key uses the trigger scope).');
    }
    // RT-11 — steps and timing.
    const steps = Array.isArray(wf.steps) ? wf.steps : [];
    if (!steps.length || steps.length > L.steps_per_workflow) add('RT-11', '/steps', `The runtime accepts 1 to ${L.steps_per_workflow} steps; this workflow has ${steps.length}.`, 'Shorten the sequence.');
    let totalWait = 0;
    steps.forEach((s, i) => {
      if (!profile.steps.types.includes(s.type)) add('RT-11', `/steps/${i}/type`, `Step type "${s.type}" is not executed by the runtime (only ${profile.steps.types.join(', ')}).`, 'Rewrite as a linear chain; branches and wait-for-event need an adapter.');
      if (!idRe.test(s.id ?? '')) add('RT-11', `/steps/${i}/id`, `Step id "${s.id}" does not match ${L.id_pattern}.`, 'Rename the step.');
      if (s.type === 'wait') {
        const secs = durationSeconds(profile, s.duration);
        if (!secs) add('RT-11', `/steps/${i}/duration`, `Wait "${s.duration}" must use days/hours/minutes/seconds between ${L.wait_min_seconds}s and ${L.wait_max_seconds / 86400} days.`, 'Use, for example, PT1H or P3D.');
        if (s.calendar && !profile.steps.wait_calendars.includes(s.calendar)) add('RT-11', `/steps/${i}/calendar`, `Calendar "${s.calendar}" is not supported; waits are elapsed time.`, 'Remove calendar or use elapsed.');
        totalWait += secs;
      }
    });
    if (totalWait > L.total_wait_max_seconds) add('RT-11', '/steps', `Waits total ${Math.round(totalWait / 86400)} days; the runtime allows at most ${L.total_wait_max_seconds / 86400}.`, 'Shorten the sequence.');
    if (wf.max_duration !== undefined && !durationSeconds(profile, wf.max_duration)) add('RT-11', '/max_duration', `max_duration "${wf.max_duration}" must be between 1 second and ${L.wait_max_seconds / 86400} days.`, 'Use at most P30D.');

    // Variables.
    const builtins = builtinsFor(event, profile);
    const variables = Array.isArray(wf.variables) ? wf.variables : [];
    const declared = new Map(variables.map((v) => [v.path, v]));
    variables.forEach((v, i) => {
      const at = `/variables/${i}`;
      const b = builtins[v.path];
      if (!pathRe.test(v.path ?? '') || String(v.path).split('.').some((p) => L.forbidden_path_segments.includes(p))) add('RT-12', at, `Variable path "${v.path}" is not a safe runtime path.`, 'Use lowercase dotted segments.');
      // RT-12 — the silent send-time failure: a variable the runtime never supplies.
      else if (!b) add('RT-12', at, `"${v.path}" is not a runtime built-in for "${event}", so the runtime ${v.required ? 'exits every send at send time (missing required variable)' : 'always renders its fallback'}.`, `Use a built-in (${Object.keys(builtins).join(', ')}) or implement and test a client adapter first.`, v.required ? 'critical' : 'warning');
      // RT-13 — required but not guaranteed.
      else if (v.required && !b.guaranteed) add('RT-13', at, `"${v.path}" is not always available at send time, so declaring it required makes some sends exit.`, 'Make it optional with a fallback and use | default wherever it is displayed.');
      // RT-19 — arrays only for line_items.
      if (v.type === 'array' && !(profile.variables.array_variables.includes(v.path) && trig.line_items && v.path.startsWith(`${scope}.`))) add('RT-19', at, `Array variable "${v.path}" is not supplied by the runtime.`, `Only ${scope}.line_items on cart, checkout and order triggers.`);
    });

    // Templates.
    const sends = steps.filter((s) => s.type === 'send_email');
    for (const s of sends) {
      const email = emails[s.email_id];
      const eAt = email?.artifact ?? `templates/${s.email_id}/en/email.html`;
      const tAdd = (check, message, recommended_fix, severity = 'critical') => out.push(finding({ check, severity, area: 'template', artifact: eAt, location: '', message, recommended_fix, owner_skill: 'email-template-builder' }));
      if (!email) { add('RT-15', `/steps/${steps.indexOf(s)}/email_id`, `Email "${s.email_id}" has no compiled subject, HTML and text.`, 'Build the template.'); continue; }
      if (/[\r\n]/.test(email.subject ?? '') || !email.subject) tAdd('RT-15', 'The subject is empty or contains a line break.', 'Write a one-line subject.');
      for (const [part, text] of [['subject', email.subject], ['html', email.html], ['text', email.text]]) {
        if (typeof text !== 'string' || !text) { tAdd('RT-15', `The ${part} part is empty.`, 'Rebuild the template.'); continue; }
        if (text.length > L.template_max_chars) tAdd('RT-18', `The ${part} part is ${text.length} characters; the runtime accepts at most ${L.template_max_chars}.`, 'Reduce the template.');
        // RT-15 — syntax: render with the runtime renderer and dummy values for every declared variable.
        try { renderRuntimeTemplate(text, dummyValues([...declared.keys()]), part === 'html'); } catch (e) {
          if (e.code === 'syntax' || e.code === 'unsafe_url' || e.code === 'invalid_money' || e.code === 'invalid_date') tAdd('RT-15', `${part}: ${e.message}. The runtime language is ${profile.templates.output_grammar} and ${profile.templates.loop.form}.`, 'Rewrite the placeholder in the runtime language (no if/unless, upcase or truncate).');
        }
        for (const r of templateRefs(text)) {
          if (r.path.startsWith('item.')) {
            const field = r.path.slice(5);
            if (r.loopSource && LOOP_ITEM_FIELDS.includes(field) && !profile.templates.loop.item_guaranteed.includes(field) && !r.hasDefault) tAdd('RT-14', `${part}: ${r.raw} may be empty at send time and has no | default, so the send exits.`, `Add | default: "…" (only ${profile.templates.loop.item_guaranteed.join(', ')} are always present).`);
            continue;
          }
          // RT-12 — referenced but undeclared (the plugin rejects the import).
          if (!declared.has(r.path)) { tAdd('RT-12', `${part}: "${r.path}" is referenced but not declared in ${wf.workflow_id}.`, 'Declare it (it must be a runtime built-in).'); continue; }
          const b = builtins[r.path];
          // RT-14 — optional values displayed without a default exit the send when empty.
          if (b && !r.hasDefault && !r.isLoopSource && (!b.guaranteed || !declared.get(r.path).required)) tAdd('RT-14', `${part}: ${r.raw} has no | default but "${r.path}" can be empty at send time, so the send exits.`, `Add | default: "${declared.get(r.path).fallback ?? '…'}".`);
          if (r.isLoopSource && !profile.templates.loop.sources.includes(r.path)) tAdd('RT-19', `${part}: the runtime loops only over ${profile.templates.loop.sources.join(', ')}.`, 'Remove the loop.');
        }
      }
      // RT-16 — commercial footer.
      if (wf.legal_class === 'commercial') for (const v of profile.commercial_footer) {
        if (!declared.has(v) || !templateRefs(email.html).some((r) => r.path === v)) tAdd('RT-16', `Commercial HTML must reference and declare {{ ${v} }}.`, 'Use the standard footer component.');
      }
    }
  }
  return out;
}
