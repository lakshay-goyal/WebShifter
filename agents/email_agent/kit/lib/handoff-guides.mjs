// Guide skeletons of a handoff package (PRD §21.4): README.md, build-guide.md, capability-gaps.md, headers.md and
// go-live-checklist.md. A skeleton carries every exact canonical value; each place the integration-handoff skill must
// complete is one line starting with TO_COMPLETE. Pure functions of the package plan: no timestamps, no I/O.
import { UNMAPPED } from '../adapters/shared.mjs';

export const TO_COMPLETE = '[[TO-COMPLETE]] ';
export const GUIDE_FILES = ['README.md', 'build-guide.md', 'capability-gaps.md', 'headers.md', 'go-live-checklist.md'];

/** PRD §21.4, go-live checklist, in the PRD's order. */
export const GO_LIVE_ITEMS = [
  'Sending domain authenticated with SPF, DKIM and DMARC, aligned with the From address',
  'One-click unsubscribe headers present on commercial email',
  'Suppression and bounce handling enabled',
  'Consent field mapped and the guard tested with an unsubscribed test contact',
  'Each workflow run end-to-end with a test contact, including the exit path',
  'A test send per template to Gmail, Outlook and Apple Mail seed addresses',
  'An adversarial-data test send to confirm escaping',
  'Fallbacks verified with a contact that has no first name',
  'All workflows created in draft or paused state and activated by a named person',
];

const code = (v) => `\`${typeof v === 'string' ? v : JSON.stringify(v)}\``;
const todo = (text) => `${TO_COMPLETE}${text}`;
const join = (lines) => lines.join('\n') + '\n';

function adapterLines(pkg) {
  const c = pkg.caps;
  const lines = [];
  if (c.fallback) lines.push(`- Adapter: none. **No adapter exists for target "${pkg.target}".** This is the generic package: templates in the neutral placeholder syntax, an event contract and a generic build guide. Nothing in it is specific to ${pkg.target}.`);
  else if (c.adapter === 'generic') lines.push('- Adapter: generic — the package for a target without an adapter: templates in the neutral placeholder syntax, an event contract and a generic build guide.');
  else lines.push(`- Adapter: ${c.adapter} — ${c.label}`);
  lines.push(`- Adapter facts verified on: ${c.verified_on}; sources: ${c.sources.join(', ')}`);
  lines.push(`- Template syntax: ${c.template_syntax} (files \`email.${c.template_extension}\`)`);
  lines.push(`- Escaping by the target: ${c.escapes_by_default === true ? 'yes' : c.escapes_by_default === false ? 'no — the sending code must escape (see variable-mapping.json, sending_code_must_escape)' : 'unknown'}${c.escaping_note ? `. ${c.escaping_note}` : ''}`);
  lines.push(`- Maximum delay: ${c.max_delay ?? 'not recorded [U]'}`);
  lines.push(`- Workflow API: ${c.workflow_api ? Object.values(c.workflow_api).map((a) => `${a.method} ${a.path} ${a.evidence} (${a.note})`).join('; ') + ' — payloads/ holds drafts whose body shape is unverified [U]' : 'none recorded — workflows are built by hand from build-guide.md'}`);
  return lines;
}

function excludedLines(pkg) {
  const lines = [];
  for (const x of pkg.excluded) lines.push(`- ${x.kind} ${code(x.id)} — ${x.reason}`);
  for (const r of pkg.rejected) lines.push(`- template ${code(`${r.email_id}/${r.lang}`)} — not transpiled: ${r.errors.map((e) => e.message).join(' | ')}`);
  return lines.length ? lines : ['- none'];
}

function readme(pkg) {
  const t = pkg.target;
  return join([
    `# Handoff package — ${t}`, '',
    `- Store: ${pkg.store}`, `- Target: ${t}`, ...adapterLines(pkg),
    '- Network: this package was written from local files only; no platform API was called and nothing has been pushed.', '',
    '## Contents', '',
    '- `build-guide.md` — per workflow, the exact canonical values and the configuration steps',
    '- `event-mapping.json` — canonical event → name on the target (or unmapped)',
    '- `variable-mapping.json` — canonical variable → name on the target (or unmapped), data contracts per email, variables the sending code must escape',
    '- `capability-gaps.md`, `capability-gaps.json` — canonical features the target is not shown to express, with workarounds; excluded artifacts',
    `- \`templates/<email_id>/<lang>/email.${pkg.caps.template_extension}\`, \`email.txt\` — transpiled templates; never edit them by hand`,
    ...(pkg.caps.workflow_api ? ['- `payloads/` — draft payloads; the body shape is unverified [U]'] : []),
    '- `headers.md` — headers per email', '- `go-live-checklist.md`', '',
    '## Packaged', '',
    ...(pkg.workflows.length ? pkg.workflows.map((w) => `- ${code(w.id)} — ${w.doc.name}: ${w.emails.filter((e) => e.result.ok).map((e) => `${e.email_id}/${e.lang}`).join(', ') || 'no template'}`) : ['- nothing']), '',
    '## Excluded', '', ...excludedLines(pkg), '',
    '## Order of work', '', todo(`The order in which the integrator works through this package on ${t}.`), '',
    '## What is automated and what is manual', '', todo(`Which parts of the build ${t} automates and which are manual, from the target reference.`),
  ]);
}

function sendLines(pkg, w, step) {
  const lines = [];
  const emails = w.emails.filter((e) => e.email_id === step.email_id);
  if (!emails.length) lines.push(`     - no compiled template found for ${code(step.email_id)}`);
  for (const e of emails) {
    if (!e.result.ok) { lines.push(`     - ${e.lang}: template not transpiled — see capability-gaps.md`); continue; }
    lines.push(`     - ${e.lang}: template ${code(`templates/${e.email_id}/${e.lang}/email.${pkg.caps.template_extension}`)}, plain text ${code(`templates/${e.email_id}/${e.lang}/email.txt`)}`);
    lines.push(`       - Subject: ${code(e.subject)}${e.result.subject !== e.subject ? ` — on the target: ${code(e.result.subject)}` : ''}`);
    lines.push(`       - Preview text: ${code(e.preview_text)}${e.result.preview_text !== e.preview_text ? ` — on the target: ${code(e.result.preview_text)}` : ''}`);
  }
  return lines;
}

function workflowSection(pkg, w) {
  const d = w.doc;
  const trig = w.mapping.events.find((e) => e.canonical === d.trigger.event);
  const lines = [
    `## ${d.workflow_id} — ${d.name}`, '',
    `- Canonical file: ${code(w.rel)} (revision ${d.revision})`,
    `- Legal class: ${d.legal_class}`,
    `- Trigger event: ${code(d.trigger.event)} — ${trig?.label ?? 'not in the event catalogue'}; declared availability ${d.trigger.availability}; on ${pkg.target}: ${trig?.availability ?? 'unknown'}${trig?.origin ? ` (through the ${trig.origin} ${trig.origin_evidence ?? ''})`.replace(' )', ')') : ''}; name on ${pkg.target}: ${trig?.platform_name ?? UNMAPPED}`,
    ...(d.trigger.derivation ? [`- Trigger derivation: ${code(d.trigger.derivation)}`] : []),
    ...(d.trigger.offset ? [`- Trigger offset: ${code(d.trigger.offset)}`] : []),
    ...(d.trigger.at_local_time ? [`- Trigger local time: ${code(d.trigger.at_local_time)}`] : []),
    `- Entry filter: ${d.entry.filter ? code(d.entry.filter) : 'none'}`,
    `- Dedupe key: ${code(d.entry.dedupe_key)}`,
    `- Re-entry: ${code(d.entry.reentry)}`,
    `- Guard (checked before every send): ${d.guard ? code(d.guard) : 'none'}`,
    `- Consent: unsubscribe ${d.consent.unsubscribe}; footer requirements ${code(d.consent.footer_requirements ?? [])}`,
    ...(d.consent.by_market ?? []).map((m) => `  - Market ${m.market}: basis ${code(m.basis)}${m.evidence ? ` (${m.evidence})` : ''}${m.note ? ` — ${m.note}` : ''}`),
    '- Exit conditions:',
    ...((d.exit_conditions ?? []).length ? d.exit_conditions.map((x) => `  - ${code(x.id)} → ${x.outcome}: ${code(x.when)}${x.description ? ` — ${x.description}` : ''}`) : ['  - none']),
  ];
  for (const k of ['suppression', 'frequency', 'send_window', 'max_duration', 'priority', 'mutually_exclusive_with', 'error_handling']) {
    if (d[k] !== undefined) lines.push(`- ${k}: ${code(d[k])}`);
  }
  lines.push(`- Steps (start at ${code(d.start_at)}):`);
  d.steps.forEach((s, i) => {
    const n = `  ${i + 1}. ${code(s.id)}`;
    if (s.type === 'wait') lines.push(`${n} wait ${code(s.duration)}, calendar ${s.calendar ?? 'elapsed'} → ${code(s.next)}`);
    else if (s.type === 'send_email') lines.push(`${n} send ${code(s.email_id)} → ${code(s.next)}`, ...sendLines(pkg, w, s));
    else if (s.type === 'branch') lines.push(`${n} branch: ${s.cases.map((c) => `when ${code(c.when)} → ${code(c.next)}`).join('; ')}; default → ${code(s.default)}`);
    else lines.push(`${n} exit, outcome ${code(s.outcome)}`);
  });
  if (w.emitted.build_notes.length) lines.push('- Adapter notes:', ...w.emitted.build_notes.map((x) => `  - ${x}`));
  lines.push(`- Capability gaps: ${w.gaps.length ? w.gaps.map((g) => g.id).join(', ') + ' (capability-gaps.md)' : 'none'}`, '');
  lines.push(todo(`Numbered configuration steps for ${d.workflow_id} in ${pkg.target}'s own terms, using the exact values above; state which steps are manual.`), '');
  return lines;
}

function buildGuide(pkg) {
  return join([
    `# Build guide — ${pkg.target}`, '',
    'Values in code spans are copied from the canonical files and must be used exactly. Conditions are canonical JSON.', '',
    ...pkg.workflows.flatMap((w) => workflowSection(pkg, w)),
    ...(pkg.workflows.length ? [] : ['No workflow is packaged.', '']),
    '## Excluded', '', ...excludedLines(pkg),
  ]);
}

function gapsGuide(pkg) {
  const lines = [`# Capability gaps — ${pkg.target}`, '', 'Each gap is a canonical feature the target is not shown to express. The canonical workflow is never altered to fit the target.', ''];
  for (const w of pkg.workflows) {
    lines.push(`## ${w.id}`, '');
    if (!w.gaps.length) lines.push('No gap found.', '');
    for (const g of w.gaps) {
      lines.push(`### ${g.id} — ${g.feature}`, '', `- Detail: ${g.detail}`, g.workaround ? `- Workaround: ${g.workaround}` : '- Status: unresolved', '');
    }
  }
  lines.push('## Excluded artifacts', '', ...excludedLines(pkg), '');
  if (pkg.workflows.some((w) => w.gaps.length)) lines.push(todo(`Review every gap against the ${pkg.target} reference: confirm or replace the suggested workaround; a gap without one stays marked "Status: unresolved".`));
  return join(lines);
}

function headersGuide(pkg) {
  const s = pkg.sender ?? {};
  const val = (k) => (s[k]?.value !== undefined ? code(s[k].value) : 'not set in the business profile');
  const lines = [
    `# Headers — ${pkg.target}`, '',
    `- From name: ${val('from_name')}`, `- From address: ${val('from_address')}`, `- Reply-To: ${val('reply_to')}`,
    '- One-click unsubscribe means a `List-Unsubscribe` header with one HTTPS URI and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, both covered by the DKIM signature.', '',
  ];
  for (const w of pkg.workflows) {
    const applies = w.doc.legal_class === 'commercial' || w.doc.consent.unsubscribe === 'required';
    const why = w.doc.legal_class === 'commercial' ? 'commercial email' : `transactional email; the workflow's consent.unsubscribe is ${w.doc.consent.unsubscribe}`;
    for (const id of [...new Set(w.emails.filter((e) => e.result.ok).map((e) => e.email_id))]) {
      lines.push(`## ${id}`, '', `- Workflow: ${code(w.id)}`, `- Legal class: ${w.doc.legal_class}`, `- One-click unsubscribe headers: ${applies ? 'apply' : 'do not apply'} — ${why}`, '');
    }
  }
  lines.push(todo(`How ${pkg.target} sets From, Reply-To and the unsubscribe headers for these emails, and which of them the integrator must add.`));
  return join(lines);
}

function checklist(pkg) {
  return join([
    `# Go-live checklist — ${pkg.target}`, '',
    ...adapterLines(pkg).slice(0, 2), `- Workflows in this package: ${pkg.workflows.map((w) => code(w.id)).join(', ') || 'none'}`, '',
    ...GO_LIVE_ITEMS.map((x) => `- [ ] ${x}`), '',
    todo(`Target-specific checks for ${pkg.target} from the target reference: how each test send and the exit-path test are run there, and where draft or paused state is set.`),
  ]);
}

/** @returns {Record<string,string>} guide file name → generated body */
export function renderGuides(pkg) {
  return { 'README.md': readme(pkg), 'build-guide.md': buildGuide(pkg), 'capability-gaps.md': gapsGuide(pkg), 'headers.md': headersGuide(pkg), 'go-live-checklist.md': checklist(pkg) };
}
