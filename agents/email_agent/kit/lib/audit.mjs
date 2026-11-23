// Validation report mechanics (PRD §23.3, §23.4; blueprint §3.8): what the report covers, which workflow or email a
// finding belongs to, readiness, summary, and the Markdown companion. Shared by `audit`, `audit review`,
// `links check`, `validate report` and the workbook. Nothing here decides anything: readiness is computed from findings.
import fs from 'node:fs';
import path from 'node:path';
import { globStore, readJson, storeDir, walk } from './paths.mjs';
import { hashFile, hashJson, sha256 } from './hash.mjs';
import { finding, sortFindings, countBySeverity } from './findings.mjs';
import { loadPipeline, TOOLKIT_VERSION } from './manifest.mjs';
import { AUDITOR, CHECK_CATALOGUE_VERSION, CHECK_GROUPS } from './audit-catalogue.mjs';

export const REPORT_JSON = 'reports/validation-report.json';
export const REPORT_MD = 'reports/validation-report.md';
export const REPORT_FILES = [REPORT_JSON, REPORT_MD];

const EMAIL_RE = /^em_[a-z0-9_]{3,60}$/;
const WORKFLOW_RE = /^wf_[a-z0-9_]{3,60}$/;
const tryJson = (file) => { try { return readJson(file); } catch { return null; } };
const sortObject = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/**
 * Store-relative path → hash of every file the validation report must cover: the declared inputs of
 * reports/validation-report.json in pipeline.json, hashed with hashFile. `only` limits the per-email and
 * per-workflow files to the given IDs (a scoped audit); shared files are always covered.
 */
export function reportCovers(root, only = null) {
  const inputs = loadPipeline().artifacts.find((a) => a.artifact === REPORT_JSON).inputs;
  const covers = {};
  for (const input of inputs) {
    for (const rel of globStore(root, input.path)) {
      if (only && !inScope(rel, only)) continue;
      covers[rel] = hashFile(path.join(root, rel));
    }
  }
  return sortObject(covers);
}

/** Paths whose hash in `covers` differs from the current one, or that are missing on either side. */
export function coverDifferences(root, covers) {
  const now = reportCovers(root);
  const out = [];
  for (const rel of new Set([...Object.keys(now), ...Object.keys(covers ?? {})])) {
    if (now[rel] === covers?.[rel]) continue;
    out.push({ path: rel, state: !(rel in now) ? 'removed' : !(rel in (covers ?? {})) ? 'not covered' : 'changed' });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/** SHA-256 of the raw bytes of every file under the store except the two report files (QA-3). */
export function hashStore(root) {
  const out = {};
  for (const rel of walk(root)) if (!REPORT_FILES.includes(rel)) out[rel] = sha256(fs.readFileSync(path.join(root, rel)));
  return out;
}

export function diffHashes(before, after) {
  const changed = [];
  for (const rel of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[rel] !== after[rel]) changed.push(rel);
  }
  return changed.sort();
}

// ───────────────────────────── entities and attribution ─────────────────────────────

/**
 * Workflows and emails of a store: the plan's, plus any that exist only as files.
 * @returns {{plan:object|null, workflows:string[], emails:string[], workflowOf:Record<string,string>, langs:Record<string,string[]>}}
 */
export function loadEntities(root) {
  const plan = tryJson(path.join(root, 'plan/email-plan.json'));
  const workflows = new Set(Object.keys(plan?.workflows ?? {}).filter((id) => WORKFLOW_RE.test(id)));
  const emails = new Set(Object.keys(plan?.emails ?? {}).filter((id) => EMAIL_RE.test(id)));
  const workflowOf = {};
  const langs = {};
  for (const [id, e] of Object.entries(plan?.emails ?? {})) {
    if (e?.workflow_id) workflowOf[id] = e.workflow_id;
    langs[id] = e?.languages ?? plan?.languages ?? ['en'];
  }
  const addLang = (id, lang) => { if (!(plan?.emails ?? {})[id]) langs[id] = [...new Set([...(langs[id] ?? []), lang])].sort(); };
  for (const rel of globStore(root, 'workflows/*.workflow.json')) {
    const id = rel.split('/')[1].replace('.workflow.json', '');
    if (!WORKFLOW_RE.test(id)) continue;
    workflows.add(id);
    const wf = tryJson(path.join(root, rel));
    for (const s of Array.isArray(wf?.steps) ? wf.steps : []) if (s?.type === 'send_email' && EMAIL_RE.test(s.email_id ?? '') && !workflowOf[s.email_id]) workflowOf[s.email_id] = id;
  }
  for (const rel of globStore(root, 'content/*.content.json')) {
    const [id, lang] = rel.split('/')[1].split('.');
    if (EMAIL_RE.test(id)) { emails.add(id); addLang(id, lang); }
  }
  for (const rel of globStore(root, 'templates/*/*/source.mjml')) {
    const [, id, lang] = rel.split('/');
    if (EMAIL_RE.test(id)) { emails.add(id); addLang(id, lang); }
  }
  return { plan, workflows: [...workflows].sort(), emails: [...emails].sort(), workflowOf, langs };
}

/** Whether a covered file belongs to a scoped audit: shared files always do. */
function inScope(rel, only) {
  const m = /^(?:content\/(em_[a-z0-9_]+)\.|templates\/(em_[a-z0-9_]+)\/|workflows\/(wf_[a-z0-9_]+)\.workflow\.json$)/.exec(rel);
  if (!m) return true;
  return only.includes(m[1] ?? m[2] ?? m[3]);
}

/**
 * The emails and workflows a finding is attached to (PRD §23.4: a critical finding blocks the artifact it is attached to).
 * By artifact path; a finding on a whole directory (`templates`, `content`, `previews`, `workflows`) is attached to
 * everything in it; a plan finding is attached through its location (`/emails/<id>`, `/workflows/<id>`).
 * @returns {{emails:string[], workflows:string[]}}
 */
export function attribute(f, ent) {
  const a = f.artifact ?? '';
  let m;
  if ((m = /^(?:content\/(em_[a-z0-9_]+)\.|(?:templates|previews)\/(em_[a-z0-9_]+)(?:\/|$))/.exec(a))) return { emails: [m[1] ?? m[2]], workflows: [] };
  if ((m = /^workflows\/(wf_[a-z0-9_]+)\.workflow\.json$/.exec(a))) return { emails: [], workflows: [m[1]] };
  if (a === 'templates' || a === 'content' || a === 'previews') return { emails: [...ent.emails], workflows: [] };
  if (a === 'workflows') return { emails: [], workflows: [...ent.workflows] };
  if (a === 'plan/email-plan.json') {
    if ((m = /^\/emails\/(em_[a-z0-9_]+)/.exec(f.location ?? ''))) return { emails: [m[1]], workflows: [] };
    if ((m = /^\/workflows\/(wf_[a-z0-9_]+)/.exec(f.location ?? ''))) return { emails: [], workflows: [m[1]] };
  }
  return { emails: [], workflows: [] };
}

/** Findings per email and per workflow, counted by severity. */
export function tally(findings, ent) {
  const blank = () => ({ critical: 0, warning: 0, info: 0 });
  const emails = Object.fromEntries(ent.emails.map((id) => [id, blank()]));
  const workflows = Object.fromEntries(ent.workflows.map((id) => [id, blank()]));
  for (const f of findings) {
    const at = attribute(f, ent);
    for (const id of at.emails) if (EMAIL_RE.test(id)) (emails[id] ??= blank())[f.severity]++;
    for (const id of at.workflows) if (WORKFLOW_RE.test(id)) (workflows[id] ??= blank())[f.severity]++;
  }
  return { emails, workflows };
}

/** Readiness by PRD §23.4: critical → blocked; a workflow containing a blocked email is blocked; warnings → ready_with_warnings. */
export function computeReadiness(findings, ent, only = null) {
  const t = tally(findings, ent);
  const state = (c) => (c.critical > 0 ? 'blocked' : c.warning > 0 ? 'ready_with_warnings' : 'ready');
  const emails = {};
  for (const id of Object.keys(t.emails).sort()) emails[id] = state(t.emails[id]);
  const workflows = {};
  for (const id of Object.keys(t.workflows).sort()) {
    let s = state(t.workflows[id]);
    for (const [em, wf] of Object.entries(ent.workflowOf)) {
      if (wf !== id || !(em in emails)) continue;
      if (emails[em] === 'blocked') s = 'blocked';
      else if (emails[em] === 'ready_with_warnings' && s === 'ready') s = 'ready_with_warnings';
    }
    workflows[id] = s;
  }
  if (only) {
    for (const id of Object.keys(emails)) if (!only.includes(id) && !only.includes(ent.workflowOf[id])) delete emails[id];
    for (const id of Object.keys(workflows)) if (!only.includes(id) && !Object.keys(emails).some((em) => ent.workflowOf[em] === id)) delete workflows[id];
  }
  return { workflows, emails };
}

export function computeSummary(findings, readiness, { scoped = false } = {}) {
  const c = countBySeverity(findings);
  const states = [...Object.values(readiness.workflows), ...Object.values(readiness.emails)];
  const blocked = states.filter((s) => s === 'blocked').length;
  return {
    critical: c.critical, warning: c.warning, info: c.info,
    deployment_ready: !scoped && c.critical === 0 && blocked === 0,
    ready_artifacts: states.length - blocked, blocked_artifacts: blocked,
  };
}

// ───────────────────────────── review records ─────────────────────────────

/** Content files of one email, as store-relative paths, sorted. */
export function contentFilesOf(root, emailId) {
  return globStore(root, 'content/*.content.json').filter((rel) => rel.split('/')[1].startsWith(`${emailId}.`));
}

/**
 * Hash a review record stands for: the content file of the reviewed language, or — when no language was named and the
 * email has several — every language version together. Null when there is nothing to hash.
 */
export function reviewedContentHash(root, emailId, lang = null) {
  const files = contentFilesOf(root, emailId);
  if (lang) {
    const rel = `content/${emailId}.${lang}.content.json`;
    return files.includes(rel) ? hashFile(path.join(root, rel)) : null;
  }
  if (!files.length) return null;
  if (files.length === 1) return hashFile(path.join(root, files[0]));
  return hashJson(files.map((rel) => [rel, hashFile(path.join(root, rel))]));
}

/** Review records that still stand for the current content. */
export function currentReviewRecords(root, records = {}) {
  const out = {};
  for (const [id, rec] of Object.entries(records ?? {})) {
    if (rec?.content_sha256 && reviewedContentHash(root, id, rec.lang ?? null) === rec.content_sha256) out[id] = rec;
  }
  return sortObject(out);
}

// ───────────────────────────── assembling the report ─────────────────────────────

const skippedFinding = (check, artifact, message, fix) => finding({
  check: 'AUD-04', severity: 'warning', area: 'package', artifact, location: check, message, recommended_fix: fix, owner_skill: AUDITOR,
});

/** Give every finding a unique ID; identical findings collapse to one. */
function uniqueFindings(findings) {
  const seen = new Map();
  const out = [];
  for (const f of findings) {
    const key = hashJson([f.check, f.severity, f.artifact, f.location, f.message, f.source]);
    if (seen.has(key)) continue;
    seen.set(key, true);
    out.push(f);
  }
  const ids = new Map();
  return sortFindings(out).map((f) => {
    const n = (ids.get(f.id) ?? 0) + 1;
    ids.set(f.id, n);
    return n === 1 ? f : { ...f, id: `${f.id}-${n}` };
  });
}

/**
 * Bring a report to a consistent state for the files now on disk: review status, the warnings that stand for skipped
 * checks (AUD-04 for links, images and the review pass), unique sorted findings, readiness and summary.
 * @param {object} report  partial or complete report; `findings`, `checks` and `review` are read
 * @param {{only?:string[]|null}} [opts] scope of a partial audit
 */
export function finalizeReport(root, report, { only = null } = {}) {
  const ent = loadEntities(root);
  const checks = report.checks.map((c) => ({ ...c }));
  const check = (name) => checks.find((c) => c.check === name);
  const hasHtml = globStore(root, 'templates/*/*/email.html').length > 0;

  // Review pass: status and its check entry follow from the records that still match the content.
  const records = currentReviewRecords(root, report.review?.emails);
  const reviewable = ent.emails.filter((id) => contentFilesOf(root, id).length > 0 && (!only || only.includes(id) || only.includes(ent.workflowOf[id])));
  const unreviewed = reviewable.filter((id) => !records[id]);
  const status = Object.keys(records).length === 0 ? 'not_run' : unreviewed.length === 0 ? 'complete' : 'partial';
  const review = { status, ...(Object.keys(records).length ? { emails: records } : {}) };
  const rc = check('review');
  if (rc) {
    delete rc.reason;
    if (!reviewable.length) Object.assign(rc, { status: 'skipped', reason: 'No content files exist, so there is nothing to review.' });
    else if (unreviewed.length) Object.assign(rc, { status: 'skipped', reason: `The model review pass is recorded for ${reviewable.length - unreviewed.length} of ${reviewable.length} email(s). Not reviewed: ${unreviewed.join(', ')}.` });
    else rc.status = 'run';
  }

  let findings = report.findings.filter((f) => !(f.check === 'AUD-04' && ['links', 'images', 'review'].includes(f.location)));
  for (const name of ['links', 'images']) {
    const c = check(name);
    if (c?.status === 'skipped' && hasHtml) {
      findings.push(skippedFinding(name, 'templates',
        name === 'links' ? 'Static links were not resolved (rule K-03): the check is skipped, not passed.' : 'Static images were not requested and their weight is not recorded (rule I-06): the check is skipped, not passed.',
        `With network access, run: node kit/cli.mjs links check --store ${report.store_id}`));
    }
  }
  for (const id of unreviewed) {
    findings.push(skippedFinding('review', contentFilesOf(root, id)[0],
      `The model review pass has not been recorded for ${id}, or its content changed after the review.`,
      `Review the email against references/content-review-checklist.md, then record it: node kit/cli.mjs audit review --store ${report.store_id} --email ${id}`));
  }
  findings = uniqueFindings(findings);
  const readiness = computeReadiness(findings, ent, only);
  return {
    schema: 'urn:emailkit:validation-report', schema_version: '1-0-0',
    store_id: report.store_id, package_revision: report.package_revision,
    check_catalogue_version: CHECK_CATALOGUE_VERSION, toolkit_version: TOOLKIT_VERSION,
    summary: computeSummary(findings, readiness, { scoped: !!only }),
    findings, checks, review, readiness,
    covers: reportCovers(root, only),
  };
}

export function loadReport(store) {
  const file = path.join(storeDir(store), REPORT_JSON);
  return fs.existsSync(file) ? tryJson(file) : null;
}

/** Write the two report files. JSON is written with sorted findings and stable key order, so equal reports are byte-identical. */
export function writeReport(store, report) {
  const root = storeDir(store);
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(root, REPORT_JSON), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(root, REPORT_MD), renderMarkdown(report, root));
}

// ───────────────────────────── descriptive indicators (PRD §23.7) ─────────────────────────────

/** Counts of objective facts only; never used for gating. */
export function indicators(root) {
  const tokens = tryJson(path.join(root, 'design/email.tokens.json'));
  let total = 0;
  let confident = 0;
  (function scan(node) {
    if (!node || typeof node !== 'object') return;
    if ('$value' in node) {
      total++;
      if (['high', 'medium'].includes(node.$extensions?.['dev.emailkit']?.confidence)) confident++;
      return;
    }
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) scan(v);
  })(tokens);
  let cited = 0;
  for (const rel of globStore(root, 'content/*.content.json')) {
    (function scan(node) {
      if (Array.isArray(node)) node.forEach(scan);
      else if (node && typeof node === 'object') {
        if (Array.isArray(node.claims) && node.claims.length) cited++;
        Object.values(node).forEach(scan);
      }
    })(tryJson(path.join(root, rel))?.blocks);
  }
  return { tokens_total: total, tokens_high_or_medium: confident, cited_blocks: cited };
}

// ───────────────────────────── Markdown companion ─────────────────────────────

const LABEL = { ready: 'Ready', ready_with_warnings: 'Ready with warnings', blocked: 'Blocked' };
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

/** The same content as the JSON report, in prose for the operator (PRD §23.3). No timestamps. */
export function renderMarkdown(report, root = null) {
  const s = report.summary;
  const lines = [
    `# Validation report — ${report.store_id}`,
    '',
    `Package revision ${report.package_revision} · check catalogue ${report.check_catalogue_version} · toolkit ${report.toolkit_version ?? ''}`.trim(),
    '',
    '## Summary',
    '',
    `- Deployment ready: **${s.deployment_ready ? 'yes' : 'no'}**`,
    `- Findings: ${s.critical} critical, ${s.warning} warning, ${s.info} info`,
    `- Workflows and emails: ${s.ready_artifacts} not blocked, ${s.blocked_artifacts} blocked`,
    `- Model review pass: ${report.review.status.replace('_', ' ')}${report.review.emails ? ` (${Object.keys(report.review.emails).length} email(s) recorded)` : ''}`,
    '',
    'A critical finding blocks the artifact it is attached to and any workflow containing a blocked email. Warnings do not',
    'block; each must be resolved or accepted by the reviewer before release. A skipped check is not a pass.',
    'Compliance items need human review; this report is not legal advice.',
    '',
  ];
  const blocked = [...Object.entries(report.readiness.workflows), ...Object.entries(report.readiness.emails)].filter(([, v]) => v === 'blocked').map(([k]) => k);
  lines.push('## Readiness', '');
  if (blocked.length) lines.push(`Blocked: ${blocked.join(', ')}`, '');
  lines.push('| Workflow | Readiness |', '|---|---|');
  for (const [id, v] of Object.entries(report.readiness.workflows)) lines.push(`| ${id} | ${LABEL[v]} |`);
  if (!Object.keys(report.readiness.workflows).length) lines.push('| (none) | |');
  lines.push('', '| Email | Readiness |', '|---|---|');
  for (const [id, v] of Object.entries(report.readiness.emails)) lines.push(`| ${id} | ${LABEL[v]} |`);
  if (!Object.keys(report.readiness.emails).length) lines.push('| (none) | |');
  lines.push('');

  for (const sev of ['critical', 'warning', 'info']) {
    const list = report.findings.filter((f) => f.severity === sev);
    lines.push(`## ${sev[0].toUpperCase()}${sev.slice(1)} findings (${list.length})`, '');
    if (!list.length) { lines.push('None.', ''); continue; }
    for (const f of list) {
      lines.push(`- **${f.check}** \`${f.artifact}\`${f.location ? ` (${cell(f.location)})` : ''} — ${cell(f.message)}`);
      if (f.recommended_fix && sev !== 'info') lines.push(`  - Fix: ${cell(f.recommended_fix)}`);
      lines.push(`  - Owner: ${f.owner_skill}${f.source === 'review' ? ' · from the model review pass' : ''} · ID \`${f.id}\``);
    }
    lines.push('');
  }

  lines.push('## Checks', '', '| Check group | Check IDs | Status | Reason |', '|---|---|---|---|');
  for (const c of report.checks) {
    const ids = CHECK_GROUPS.find((g) => g.check === c.check)?.ids ?? '';
    lines.push(`| ${c.check} | ${cell(ids)} | ${c.status === 'run' ? 'run' : '**skipped**'} | ${cell(c.reason ?? '')} |`);
  }
  lines.push('');

  if (root) {
    const ind = indicators(root);
    lines.push('## Descriptive indicators', '',
      'Counts of objective facts (PRD §23.7). They describe the package; no threshold on them decides anything.', '',
      `- Extraction confidence: ${ind.tokens_high_or_medium} of ${ind.tokens_total} email tokens are at high or medium confidence.`,
      `- Evidence: ${ind.cited_blocks} content block(s) cite a recorded fact.`,
      '');
  }
  lines.push(`This report covers ${Object.keys(report.covers).length} file(s) by hash. It confers readiness only while those files are unchanged.`, '');
  return lines.join('\n');
}
