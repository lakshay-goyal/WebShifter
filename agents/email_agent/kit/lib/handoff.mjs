// Handoff packaging (PRD §21.4, §23.4; blueprint: integration-handoff). Reads validated canonical workflows and
// compiled templates and writes handoff/<target>/ through a platform adapter. Local files only: this module and the
// adapters contain no network code, and nothing here pushes to a platform. No timestamps are written, so the same
// inputs and target give a byte-identical tree.
import fs from 'node:fs';
import path from 'node:path';
import { storeDir, globStore, readJson } from './paths.mjs';
import { sha256 } from './hash.mjs';
import { loadManifest, approvalStates } from './manifest.mjs';
import { reportCovers } from './audit.mjs';
import { getAdapter, TARGET_RE } from '../adapters/index.mjs';
import { jsonFile, UNMAPPED, eventCatalogue } from '../adapters/shared.mjs';
import { renderGuides } from './handoff-guides.mjs';

export { TARGET_RE };
export const REPORT = 'reports/validation-report.json';
/** First line of a generated guide: the hash of the generated body that follows it. */
export const GUIDE_MARK = /^<!-- emailkit:generated sha256=([0-9a-f]{64}) -->\n/;

const tryJson = (file) => { try { return readJson(file); } catch { return null; } };
const tryText = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };

/**
 * The release gate and the validation report, as `handoff build` requires them.
 * @returns {{ok:boolean, reasons:string[], report:object|null}}
 */
export function preflight(store) {
  const root = storeDir(store);
  const reasons = [];
  const gate = approvalStates(store, loadManifest(store)).release;
  if (gate !== 'approved') reasons.push(`the release gate is ${gate}; the handoff is built only from an approved release`);
  const report = tryJson(path.join(root, REPORT));
  if (!report) reasons.push(`${REPORT} is missing or unreadable; run the audit first`);
  else {
    const now = reportCovers(root);
    const covers = report.covers ?? {};
    const diff = [...new Set([...Object.keys(now), ...Object.keys(covers)])].filter((rel) => now[rel] !== covers[rel]).sort();
    if (diff.length) reasons.push(`${REPORT} is stale: it does not cover the current hash of ${diff.length} file(s) (${diff.slice(0, 4).join(', ')}${diff.length > 4 ? ', …' : ''}); re-run the audit and have the release approved again`);
  }
  return { ok: reasons.length === 0, reasons, report };
}

/** Workflows of the store with the emails each one sends: [{ id, rel, doc, emails: [{ email_id, lang, html, text, subject, preview_text }] }]. */
export function loadWorkflows(root) {
  const out = [];
  for (const rel of globStore(root, 'workflows/*.workflow.json')) {
    const doc = tryJson(path.join(root, rel));
    if (!doc?.workflow_id || !Array.isArray(doc.steps) || !doc.trigger) continue;
    const emails = [];
    for (const id of [...new Set(doc.steps.filter((s) => s.type === 'send_email').map((s) => s.email_id))]) {
      for (const htmlRel of globStore(root, `templates/${id}/*/email.html`)) {
        const lang = htmlRel.split('/')[2];
        const content = tryJson(path.join(root, `content/${id}.${lang}.content.json`)) ?? {};
        emails.push({
          email_id: id, lang, html: fs.readFileSync(path.join(root, htmlRel), 'utf8'),
          text: tryText(path.join(root, `templates/${id}/${lang}/email.txt`)) ?? '',
          subject: content.subject ?? '', preview_text: content.preview_text ?? '',
        });
      }
    }
    out.push({ id: doc.workflow_id, rel, doc, emails });
  }
  return out;
}

/** PRD §23.4: a blocked email, a blocked workflow and any workflow containing a blocked email are excluded. */
export function exclusions(report, workflows) {
  const r = report?.readiness ?? { workflows: {}, emails: {} };
  const excluded = [];
  const out = new Set();
  for (const w of workflows) {
    const ids = [...new Set(w.doc.steps.filter((s) => s.type === 'send_email').map((s) => s.email_id))];
    const blocked = ids.filter((id) => r.emails?.[id] === 'blocked');
    const reason = r.workflows?.[w.id] === 'blocked' ? 'blocked in the validation report' : blocked.length ? `contains blocked email ${blocked.join(', ')}` : null;
    if (!reason) continue;
    out.add(w.id);
    excluded.push({ kind: 'workflow', id: w.id, reason });
    for (const id of ids) excluded.push({ kind: 'email', id, reason: blocked.includes(id) ? 'blocked in the validation report' : `its workflow ${w.id} is excluded` });
  }
  return { excluded, excludedWorkflows: out };
}

/**
 * Everything a package for one target contains, computed in memory (used by `handoff check` and `handoff build`).
 * @param {string} store
 * @param {string} target
 * @param {{report?:object|null}} [opts] report: the validation report whose readiness decides the exclusions
 */
export function planPackage(store, target, { report = null } = {}) {
  const root = storeDir(store);
  const adapter = getAdapter(target);
  const caps = adapter.capabilities();
  const profile = tryJson(path.join(root, 'business-profile.json'));
  const commerce = profile?.platform?.commerce?.value ?? null;
  const all = loadWorkflows(root);
  const { excluded, excludedWorkflows } = exclusions(report, all);
  const workflows = [];
  const rejected = [];
  for (const w of all.filter((x) => !excludedWorkflows.has(x.id))) {
    const ctx = { target, commerce };
    const mapping = adapter.mapEvents(w.doc, ctx);
    const emails = w.emails.map((e) => ({ ...e, result: adapter.transpile({ html: e.html, text: e.text, subject: e.subject, preview_text: e.preview_text }, { ...ctx, workflow: w.doc }) }));
    for (const e of emails) if (!e.result.ok) rejected.push({ email_id: e.email_id, lang: e.lang, workflow_id: w.id, errors: e.result.errors });
    const gaps = adapter.check(w.doc, { ...ctx, emails }).map((g, i) => ({ id: `${w.id}:${String(i + 1).padStart(2, '0')}`, workflow_id: w.id, ...g, status: g.workaround ? 'workaround' : 'unresolved' }));
    const emitted = adapter.emit(w.doc, { ...ctx, gaps, mapping, emails });
    workflows.push({ ...w, emails, mapping, gaps, emitted });
  }
  return { store, target, adapter, caps, sender: profile?.sender ?? null, workflows, excluded, rejected };
}

/** Generated (non-guide) files of the package: relative path → content. */
export function packageFiles(pkg) {
  const { caps, target } = pkg;
  const files = {};
  const head = { target, adapter: caps.adapter, fallback: caps.fallback, verified_on: caps.verified_on };
  const emailsIndex = {};
  const mustEscape = new Map();
  const urlValues = new Map();
  const note = (map, variable, email) => map.set(variable, [...new Set([...(map.get(variable) ?? []), email])].sort());
  for (const w of pkg.workflows) {
    for (const e of w.emails.filter((x) => x.result.ok)) {
      const dir = `templates/${e.email_id}/${e.lang}`;
      files[`${dir}/email.${caps.template_extension}`] = e.result.html;
      files[`${dir}/email.txt`] = e.result.text;
      (emailsIndex[e.email_id] ??= {})[e.lang] = {
        workflow_id: w.id, template: `${dir}/email.${caps.template_extension}`, text: `${dir}/email.txt`,
        subject: e.result.subject, preview_text: e.result.preview_text, data_contracts: e.result.contracts,
      };
      for (const o of e.result.html_outputs) {
        if (o.context === 'url') note(urlValues, o.registryPath, `${e.email_id}/${e.lang}`);
        else if (caps.escapes_by_default !== true && !o.escaped) note(mustEscape, o.registryPath, `${e.email_id}/${e.lang}`);
      }
    }
    if (caps.workflow_api) for (const f of w.emitted.files) files[f.path] = f.content;
  }
  const list = (map) => [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([variable, emails]) => ({ variable, emails }));
  files['event-mapping.json'] = jsonFile({
    ...head, catalogue_version: eventCatalogue().version, unmapped_marker: UNMAPPED,
    workflows: Object.fromEntries(pkg.workflows.map((w) => [w.id, { trigger: w.mapping.trigger, events: w.mapping.events }])),
  });
  files['variable-mapping.json'] = jsonFile({
    ...head, template_syntax: caps.template_syntax, template_extension: caps.template_extension,
    escapes_by_default: caps.escapes_by_default, escaping_note: caps.escaping_note, unmapped_marker: UNMAPPED,
    sending_code_must_escape: list(mustEscape),
    whole_url_values: list(urlValues),
    workflows: Object.fromEntries(pkg.workflows.map((w) => [w.id, w.mapping.variables])),
    emails: emailsIndex,
  });
  files['capability-gaps.json'] = jsonFile({
    ...head, capabilities: caps,
    gaps: pkg.workflows.flatMap((w) => w.gaps),
    excluded: pkg.excluded,
    rejected_templates: pkg.rejected.map((r) => ({ email_id: r.email_id, lang: r.lang, workflow_id: r.workflow_id, errors: r.errors })),
  });
  return files;
}

/** 'written' | 'unchanged' | 'kept' (the file no longer holds its generated body: the skill has edited it). */
function writeGuide(file, body) {
  const text = `<!-- emailkit:generated sha256=${sha256(body)} -->\n${body}`;
  const cur = tryText(file);
  if (cur !== null) {
    if (cur === text) return 'unchanged';
    const m = GUIDE_MARK.exec(cur);
    if (!m || sha256(cur.slice(m[0].length)) !== m[1]) return 'kept';
  }
  fs.writeFileSync(file, text);
  return 'written';
}

/**
 * Write handoff/<target>/. Generated areas (templates/, payloads/, the JSON files) are replaced; a guide is written
 * only when it is absent or still holds its generated body.
 * @returns {{dir:string, files:string[], guides:Record<string,string>}}
 */
export function writePackage(pkg) {
  const rel = `handoff/${pkg.target}`;
  const dir = path.join(storeDir(pkg.store), rel);
  for (const sub of ['templates', 'payloads']) fs.rmSync(path.join(dir, sub), { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const files = packageFiles(pkg);
  for (const [name, content] of Object.entries(files)) {
    const abs = path.join(dir, name);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  const guides = {};
  for (const [name, body] of Object.entries(renderGuides(pkg))) guides[name] = writeGuide(path.join(dir, name), body);
  return { dir: rel, files: Object.keys(files).sort(), guides };
}
