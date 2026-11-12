// Semantic rules for `validate handoff --store <id>` (blueprint: integration-handoff validation checklist). Scans every
// handoff/<target>/ directory, because `manifest record --stage handoff --target <t>` runs the validator without a target.
// Read only. A critical finding carries the package directory as its artifact, so the directory is not recorded.
//
// | ID    | Severity | Rule                                                                                                   |
// |-------|----------|--------------------------------------------------------------------------------------------------------|
// | HO-01 | critical | Every packaged workflow has a section (a heading naming its ID) in build-guide.md                      |
// | HO-02 | critical | Every packaged workflow has an entry in event-mapping.json with its trigger event                      |
// | HO-03 | critical | Every packaged email has email.<ext> and email.txt, and both parse in the target syntax (checkSyntax)   |
// | HO-04 | critical | Every gap in capability-gaps.json has a workaround or status "unresolved", and its section in           |
// |       |          | capability-gaps.md (`### <gap id>`) has a `- Workaround: …` or `- Status: unresolved` line              |
// | HO-05 | critical | No artifact that the validation report blocks (PRD §23.4) is in the package                            |
// | HO-06 | critical | No key-like string in any file of the package (same scan as SEC-2)                                     |
// | HO-07 | critical | go-live-checklist.md exists and names the target                                                       |
// | HO-08 | warning  | A guide still has `[[TO-COMPLETE]]` lines                                                              |
// | HO-09 | critical | event-mapping.json, variable-mapping.json or capability-gaps.json is missing or unreadable             |
import fs from 'node:fs';
import path from 'node:path';
import { finding } from '../findings.mjs';
import { walk } from '../paths.mjs';
import { checkSyntax } from '../transpile-check.mjs';
import { SYNTAXES, TEMPLATE_EXTENSION } from '../transpile.mjs';
import { scanSecrets } from '../audit-checks.mjs';
import { loadWorkflows, exclusions, REPORT } from '../handoff.mjs';
import { TO_COMPLETE } from '../handoff-guides.mjs';

const OWNER = 'integration-handoff';
const tryText = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
const tryJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkTarget(root, target, blocked) {
  const art = `handoff/${target}/`;
  const dir = path.join(root, 'handoff', target);
  const out = [];
  const add = (check, severity, location, message, recommended_fix) => out.push(finding({ check, severity, area: 'handoff', artifact: art, location, message, recommended_fix, owner_skill: OWNER }));
  const files = walk(dir);

  const em = tryJson(path.join(dir, 'event-mapping.json'));
  const vm = tryJson(path.join(dir, 'variable-mapping.json'));
  const gj = tryJson(path.join(dir, 'capability-gaps.json'));
  for (const [name, doc] of [['event-mapping.json', em], ['variable-mapping.json', vm], ['capability-gaps.json', gj]]) {
    if (!doc || typeof doc !== 'object') add('HO-09', 'critical', name, `${name} is missing or is not valid JSON.`, `Run handoff build --target ${target} again.`);
  }

  // Packaged workflows and emails: what the index files name plus what is on disk.
  const workflows = new Set([...Object.keys(em?.workflows ?? {}), ...Object.keys(vm?.workflows ?? {})]);
  const emails = new Map(); // "id/lang" → workflow id or null
  for (const [id, langs] of Object.entries(vm?.emails ?? {})) for (const [lang, e] of Object.entries(langs)) { emails.set(`${id}/${lang}`, e.workflow_id ?? null); if (e.workflow_id) workflows.add(e.workflow_id); }
  for (const f of files) {
    let m = /^templates\/([^/]+)\/([^/]+)\//.exec(f);
    if (m && !emails.has(`${m[1]}/${m[2]}`)) emails.set(`${m[1]}/${m[2]}`, null);
    m = /^payloads\/flows\/([^/]+)\.json$/.exec(f);
    if (m) workflows.add(m[1]);
    m = /^payloads\/templates\/([^/]+)\.([^/.]+)\.json$/.exec(f);
    if (m && !emails.has(`${m[1]}/${m[2]}`)) emails.set(`${m[1]}/${m[2]}`, null);
  }

  const guide = tryText(path.join(dir, 'build-guide.md'));
  for (const wf of [...workflows].sort()) {
    if (guide === null || !new RegExp(`^#{1,6} .*\\b${escapeRe(wf)}\\b`, 'm').test(guide)) add('HO-01', 'critical', `build-guide.md ${wf}`, `build-guide.md has no section for packaged workflow ${wf}.`, `Add a heading that names ${wf} with its configuration steps, or rebuild the package.`);
    const entry = em?.workflows?.[wf];
    if (!entry || !Array.isArray(entry.events) || !entry.events.some((e) => e.roles?.includes('trigger'))) add('HO-02', 'critical', `event-mapping.json ${wf}`, `event-mapping.json has no mapping with a trigger event for packaged workflow ${wf}.`, `Run handoff build --target ${target} again.`);
  }

  const syntax = SYNTAXES.includes(vm?.template_syntax) ? vm.template_syntax : null;
  const ext = vm?.template_extension ?? (syntax ? TEMPLATE_EXTENSION[syntax] : null);
  for (const key of [...emails.keys()].sort()) {
    for (const name of [ext ? `email.${ext}` : null, 'email.txt']) {
      if (!name) continue;
      const rel = `templates/${key}/${name}`;
      const text = tryText(path.join(dir, rel));
      if (text === null) { add('HO-03', 'critical', rel, `Packaged email ${key} has no ${name}.`, `Run handoff build --target ${target} again; if the transpiler rejected the template, resolve the construct through the email-copywriter skill.`); continue; }
      if (!syntax) continue;
      const res = checkSyntax(text, syntax);
      if (!res.ok) add('HO-03', 'critical', rel, `${rel} does not parse as ${syntax}: ${res.errors.slice(0, 3).join('; ')}.`, 'Transpiled templates are never edited by hand: rebuild the package.');
    }
  }

  const gapsMd = tryText(path.join(dir, 'capability-gaps.md'));
  for (const g of gj?.gaps ?? []) {
    const stated = (typeof g.workaround === 'string' && g.workaround.trim()) || g.status === 'unresolved';
    if (!stated) add('HO-04', 'critical', `capability-gaps.json ${g.id}`, `Gap ${g.id} (${g.feature}) has neither a workaround nor the status "unresolved".`, 'State a workaround or mark the gap unresolved.');
    const section = gapsMd === null ? null : new RegExp(`^### ${escapeRe(String(g.id))}\\b[^\\n]*\\n([\\s\\S]*?)(?=^#{1,3} |(?![\\s\\S]))`, 'm').exec(gapsMd);
    if (!section || !/^- (Workaround: \S|Status: unresolved)/m.test(section[1])) add('HO-04', 'critical', `capability-gaps.md ${g.id}`, `capability-gaps.md has no section "### ${g.id}" with a "- Workaround: …" or "- Status: unresolved" line.`, `Add the section for ${g.id} (${g.feature}) with its workaround, or mark it unresolved.`);
  }

  for (const wf of [...workflows].sort()) if (blocked.workflows.has(wf)) add('HO-05', 'critical', wf, `Workflow ${wf} is blocked by the validation report (or contains a blocked email) but is in the package.`, `Run handoff build --target ${target} again; blocked artifacts are excluded.`);
  for (const key of [...emails.keys()].sort()) if (blocked.emails.has(key.split('/')[0])) add('HO-05', 'critical', key, `Email ${key} is blocked by the validation report (or belongs to an excluded workflow) but is in the package.`, `Run handoff build --target ${target} again; blocked artifacts are excluded.`);

  for (const f of scanSecrets(dir)) add('HO-06', 'critical', `${f.artifact} ${f.location}`.trim(), f.message, 'Remove the value; credentials are never written to a handoff file. Revoke it if it is real.');

  const checklist = tryText(path.join(dir, 'go-live-checklist.md'));
  if (checklist === null) add('HO-07', 'critical', 'go-live-checklist.md', 'go-live-checklist.md is missing.', `Run handoff build --target ${target} and complete the checklist.`);
  else if (!checklist.includes(target)) add('HO-07', 'critical', 'go-live-checklist.md', `go-live-checklist.md does not name the target "${target}".`, 'Make the checklist specific to the target.');

  for (const f of files.filter((x) => x.endsWith('.md'))) {
    const n = (tryText(path.join(dir, f)) ?? '').split('\n').filter((l) => l.startsWith(TO_COMPLETE)).length;
    if (n) add('HO-08', 'warning', f, `${f} still has ${n} [[TO-COMPLETE]] line${n === 1 ? '' : 's'}.`, 'Complete each marked place from the target reference and remove the marker line.');
  }
  return out;
}

export async function check({ root }) {
  const base = path.join(root, 'handoff');
  if (!fs.existsSync(base)) return [];
  const targets = fs.readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  const all = loadWorkflows(root);
  const { excluded } = exclusions(tryJson(path.join(root, REPORT)), all);
  const blocked = { workflows: new Set(excluded.filter((x) => x.kind === 'workflow').map((x) => x.id)), emails: new Set(excluded.filter((x) => x.kind === 'email').map((x) => x.id)) };
  return targets.flatMap((t) => checkTarget(root, t, blocked));
}
