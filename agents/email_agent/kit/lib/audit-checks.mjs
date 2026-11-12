// Package-level checks that belong to the audit itself (PRD §23.2, §22.2): completeness, protected facts in footers,
// the key-like-string scan and the cross-workflow frequency simulation. Every other deterministic rule is reused from
// the stage validators. All functions are pure: they read files and return findings.
import fs from 'node:fs';
import path from 'node:path';
import { globStore, readJson, walk } from './paths.mjs';
import { finding } from './findings.mjs';
import { COPY_ALLOWED_STATUSES } from './reserved.mjs';
import { analyseGraph, parseDuration, successors } from './workflow-graph.mjs';
import { AUDITOR, ownerOfPath, OWNER_AREA } from './audit-catalogue.mjs';
import { REPORT_FILES } from './audit.mjs';

const tryJson = (file) => { try { return readJson(file); } catch { return null; } };
const exists = (root, rel) => fs.existsSync(path.join(root, rel));

// ───────────────────────────── completeness (AUD-01) ─────────────────────────────

/**
 * Every included scenario has its workflows; every planned email has content, source, HTML and text (PRD §23.2).
 * A stage that has produced nothing at all (workflow-only runs) is one warning, not one critical finding per email.
 * @param {object[]} existing findings already raised, so that a missing file is not reported twice
 */
export function checkCompleteness(root, ent, existing = [], store = '<store_id>') {
  const out = [];
  const already = new Set(existing.filter((f) => f.severity === 'critical').map((f) => f.artifact));
  const missing = (artifact, message, fix, severity = 'critical') => {
    if (severity === 'critical' && already.has(artifact)) return;
    const owner = ownerOfPath(artifact.includes('/') || artifact.includes('.') ? artifact : `${artifact}/`);
    out.push(finding({ check: 'AUD-01', severity, area: OWNER_AREA[owner], artifact, location: '', message, recommended_fix: fix.replace('<store_id>', store), owner_skill: owner }));
  };
  for (const [rel, what, stage] of [['business-profile.json', 'The business profile', 'discovery'], ['plan/email-plan.json', 'The email plan', 'plan']]) {
    if (!exists(root, rel)) missing(rel, `${what} does not exist, so the package cannot be checked against it.`, `Run the ${stage} stage.`);
  }
  const plan = ent.plan;
  if (!plan) return out;

  for (const [scenario, s] of Object.entries(plan.scenarios ?? {})) {
    if (s?.decision !== 'included') continue;
    if (!s.workflow_ids?.length) missing('plan/email-plan.json', `Scenario ${scenario} is included but names no workflow.`, 'List its workflows under scenarios.<id>.workflow_ids.');
  }
  for (const id of Object.keys(plan.workflows ?? {}).sort()) {
    const rel = `workflows/${id}.workflow.json`;
    if (!exists(root, rel)) missing(rel, `The plan includes workflow ${id}, but its workflow file does not exist.`, 'Run the workflows stage for this workflow.');
  }

  const anyContent = globStore(root, 'content/*.content.json').length > 0;
  const anyTemplate = globStore(root, 'templates/*/*/source.mjml').length > 0;
  const planned = Object.keys(plan.emails ?? {}).sort();
  const hasTheme = exists(root, 'design/theme.mjml');
  if (planned.length && !anyContent) {
    missing('content', `No content file exists for any of the ${planned.length} planned email(s): the copy stage has not produced anything.`, 'Run the copy stage, unless this is a workflow-only package.', 'warning');
  }
  if (planned.length && !anyTemplate) {
    missing('templates', `No template exists for any of the ${planned.length} planned email(s): the templates stage has not produced anything.`, 'Run the templates stage, unless this is a workflow-only package.', 'warning');
  } else if (anyTemplate) {
    if (!exists(root, 'design/email.tokens.json')) missing('design/email.tokens.json', 'Templates exist but the email tokens file does not.', 'Run the design stage.');
    if (!hasTheme) missing('design/theme.mjml', 'Templates exist but the generated theme does not.', 'Run: node kit/cli.mjs tokens theme --store <store_id>');
  }
  for (const id of planned) {
    for (const lang of ent.langs[id] ?? []) {
      const content = `content/${id}.${lang}.content.json`;
      const dir = `templates/${id}/${lang}`;
      if (anyContent && !exists(root, content)) missing(content, `Planned email ${id} (${lang}) has no content file.`, 'Run the copy stage for this email.');
      if (!anyTemplate) continue;
      if (!exists(root, `${dir}/source.mjml`)) { missing(`${dir}/source.mjml`, `Planned email ${id} (${lang}) has no template source.`, 'Run the templates stage for this email.'); continue; }
      if (!exists(root, `${dir}/email.html`)) missing(`${dir}/email.html`, `Email ${id} (${lang}) has a source but no compiled HTML.`, `Run: node kit/cli.mjs template build --store <store_id> --email ${id}`);
      if (!exists(root, `${dir}/email.txt`)) missing(`${dir}/email.txt`, `Email ${id} (${lang}) has no plain-text part (rule X-01).`, `Run: node kit/cli.mjs template build --store <store_id> --email ${id}`);
    }
  }
  return out;
}

// ───────────────────────────── protected facts in footers (SEC-5, AUD-02) ─────────────────────────────

/** Footer element → the profile value it displays (PRD §9.4: contact details and legal identity are protected). */
const FOOTER_FACTS = {
  postal_address: ['/sender/postal_address', 'the postal address'],
  legal_identity: ['/identity/legal_name', 'the legal name'],
  sender_identity: ['/sender/from_name', 'the sender name'],
};

/**
 * An email whose footer shows a protected fact that is not user_provided or verified is blocked (PRD §9.3; SEC-5 for
 * commercial email). The content linter reports the postal address case as a warning and leaves the gate to the audit.
 */
export function checkProtectedFacts(root, ent) {
  const out = [];
  const profile = tryJson(path.join(root, 'business-profile.json'));
  if (!profile) return out;
  for (const rel of globStore(root, 'content/*.content.json')) {
    const content = tryJson(path.join(root, rel));
    const emailId = rel.split('/')[1].split('.')[0];
    const elements = content?.footer?.elements;
    if (!Array.isArray(elements)) continue;
    const planEntry = ent.plan?.emails?.[emailId];
    const legalClass = planEntry?.legal_class ?? ent.plan?.workflows?.[ent.workflowOf[emailId]]?.legal_class ?? null;
    for (const el of elements) {
      const spec = FOOTER_FACTS[el];
      if (!spec) continue;
      const [pointer, label] = spec;
      const env = pointer.split('/').slice(1).reduce((cur, k) => cur?.[k], profile);
      const status = env?.status ?? 'missing';
      if (COPY_ALLOWED_STATUSES.includes(status)) continue;
      out.push(finding({
        check: legalClass === 'commercial' ? 'SEC-5' : 'AUD-02', severity: 'critical', area: 'compliance', artifact: rel, location: '/footer/elements',
        message: `The footer of this ${legalClass ?? 'unclassified'} email shows ${label}, but the profile's ${pointer.slice(1).replace(/\//g, '.')} is ${status === 'missing' ? 'missing' : `"${status}"`}. A protected fact may appear only when it is user_provided or verified.`,
        recommended_fix: 'Ask the operator for the value and record it in the profile through business-discovery; the email stays blocked until then.',
        owner_skill: 'business-discovery',
      }));
    }
  }
  return out;
}

// ───────────────────────────── key-like strings (SEC-2) ─────────────────────────────

const BINARY_EXT = /\.(png|jpe?g|gif|webp|avif|ico|bmp|pdf|xlsx|zip|gz|woff2?|ttf|otf|eot|mp4|webm)$/i;
const SCAN_LIMIT_BYTES = 5 * 1024 * 1024;
const SECRET_PATTERNS = [
  ['private key block', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/g],
  ['AWS access key ID', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ['Stripe secret key', /\b[sr]k_(?:live|test)_[0-9A-Za-z]{16,}\b/g],
  ['Klaviyo private API key', /\bpk_[0-9a-f]{34}\b/g],
  ['Shopify access token', /\bshp(?:at|ca|pa|ss)_[0-9a-fA-F]{32}\b/g],
  ['SendGrid API key', /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/g],
  ['Mailgun API key', /\bkey-[0-9a-f]{32}\b/g],
  ['Resend API key', /\bre_[A-Za-z0-9]{20,}\b/g],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ['secret API key', /\bsk-(?=[A-Za-z0-9_-]*[0-9])(?=[A-Za-z0-9_-]*[A-Z])[A-Za-z0-9_-]{20,}\b/g],
  ['JSON Web Token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g],
  ['bearer token', /\bBearer\s+[A-Za-z0-9._~+/-]{24,}=*/g],
  ['credential assignment', /\b(?:api[_-]?key|secret[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token|private[_-]?key|password|passwd)["']?\s*[:=]\s*["'][A-Za-z0-9_\-/+=.]{20,}["']/gi],
];
const mask = (s) => `${s.slice(0, 6)}… (${s.length} characters)`;

/** Scan every text file under the store, except the two report files, for key-like strings. The value is never printed in full. */
export function scanSecrets(root) {
  const out = [];
  for (const rel of walk(root)) {
    if (REPORT_FILES.includes(rel) || BINARY_EXT.test(rel)) continue;
    let buf;
    try { buf = fs.readFileSync(path.join(root, rel)); } catch { continue; }
    if (buf.length > SCAN_LIMIT_BYTES) buf = buf.subarray(0, SCAN_LIMIT_BYTES);
    if (buf.includes(0)) continue; // binary
    const text = buf.toString('utf8');
    const hits = [];
    for (const [label, re] of SECRET_PATTERNS) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) hits.push({ label, index: m.index, value: m[0] });
    }
    hits.sort((a, b) => a.index - b.index || a.label.localeCompare(b.label));
    const seen = new Set();
    for (const h of hits) {
      const line = text.slice(0, h.index).split('\n').length;
      const key = `${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size > 5) break;
      const owner = ownerOfPath(rel);
      out.push(finding({
        check: 'SEC-2', severity: 'critical', area: 'compliance', artifact: rel, location: `line ${line}`,
        message: `A key-like string (${h.label}) appears in this file: ${mask(h.value)}. Nothing under the outputs directory may contain secrets.`,
        recommended_fix: 'Remove the value from the file through the owning skill and, if it is a real credential, revoke it.',
        owner_skill: owner,
      }));
    }
  }
  return out;
}

// ───────────────────────────── frequency simulation (AUD-03) ─────────────────────────────

const DAY = 86400;
const MAX_PATHS = 512;
const human = (seconds) => {
  if (seconds === 0) return 'at once';
  const d = Math.floor(seconds / DAY);
  const h = Math.round((seconds - d * DAY) / 360) / 10;
  return `+${[d ? `${d} d` : '', h ? `${h} h` : ''].filter(Boolean).join(' ') || '0 h'}`;
};

/** Send offsets in seconds from the trigger, one list per path through the workflow. Business days count as calendar days. */
export function sendOffsets(wf) {
  const g = analyseGraph(wf);
  if (!g.ok) return null;
  const paths = [];
  const visit = (id, at, sends) => {
    if (paths.length >= MAX_PATHS) return;
    const step = g.byId.get(id);
    if (step.type === 'exit') { paths.push(sends); return; }
    const t = step.type === 'wait' ? at + parseDuration(step.duration).seconds : at;
    const s = step.type === 'send_email' ? [...sends, { at: t, email_id: step.email_id }] : sends;
    for (const { to } of successors(step, g.index.get(id))) visit(to, t, s);
  };
  visit(wf.start_at, 0, []);
  return paths;
}

/**
 * Synthetic customer timeline (PRD §23.2): one customer triggers every workflow at the same moment; guards, exit
 * conditions, send windows and the platform's frequency cap are not applied. For each 24-hour window that starts at a
 * send, every workflow contributes the path with the most sends in that window; mutually exclusive workflows are not
 * added together. The result is an estimate of the worst case, not a prediction.
 * @param {object[]} workflows parsed workflow documents
 */
export function simulateFrequency(workflows) {
  const sims = [];
  const skipped = [];
  for (const wf of workflows) {
    const paths = wf && Array.isArray(wf.steps) ? sendOffsets(wf) : null;
    if (!paths) { if (wf?.workflow_id) skipped.push(wf.workflow_id); continue; }
    sims.push({ id: wf.workflow_id, commercial: wf.legal_class === 'commercial', paths, excludes: new Set(wf.mutually_exclusive_with ?? []) });
  }
  sims.sort((a, b) => a.id.localeCompare(b.id));
  const starts = [...new Set(sims.flatMap((s) => s.paths.flatMap((p) => p.map((x) => x.at))))].sort((a, b) => a - b);
  const windowBest = (pool, start) => {
    const per = pool.map((s) => {
      let best = [];
      for (const p of s.paths) { const inWin = p.filter((x) => x.at >= start && x.at < start + DAY); if (inWin.length > best.length) best = inWin; }
      return { id: s.id, sends: best, excludes: s.excludes };
    }).filter((x) => x.sends.length).sort((a, b) => b.sends.length - a.sends.length || a.id.localeCompare(b.id));
    const chosen = [];
    for (const c of per) if (!chosen.some((o) => o.excludes.has(c.id) || c.excludes.has(o.id))) chosen.push(c);
    return { start, count: chosen.reduce((n, c) => n + c.sends.length, 0), workflows: chosen.map((c) => ({ id: c.id, sends: c.sends })).sort((a, b) => a.id.localeCompare(b.id)) };
  };
  const worst = (pool) => starts.map((s) => windowBest(pool, s)).reduce((best, w) => (w.count > best.count ? w : best), { start: 0, count: 0, workflows: [] });
  const all = worst(sims);
  const commercial = worst(sims.filter((s) => s.commercial));

  let gapSeconds = 0;
  let gapValue = null;
  for (const wf of workflows) {
    if (wf?.legal_class !== 'commercial') continue;
    const d = parseDuration(wf.frequency?.min_gap_between_marketing_emails);
    if (d.ok && d.seconds > gapSeconds) { gapSeconds = d.seconds; gapValue = wf.frequency.min_gap_between_marketing_emails; }
  }
  const impliedCap = gapSeconds > 0 ? Math.max(1, Math.ceil(DAY / gapSeconds)) : null;
  return { workflows: sims.length, skipped, max_per_day: all.count, max_commercial_per_day: commercial.count, window: all, commercial_window: commercial, min_gap: gapValue, implied_commercial_cap: impliedCap };
}

/** Findings of the frequency simulation: always one info line with the estimate; a warning per workflow when the commercial count exceeds the implied cap. */
export function checkFrequency(root) {
  const docs = globStore(root, 'workflows/*.workflow.json').map((rel) => tryJson(path.join(root, rel))).filter(Boolean);
  if (!docs.length) return { findings: [], simulation: null };
  const sim = simulateFrequency(docs);
  const list = (w) => w.workflows.map((x) => `${x.id} (${x.sends.map((s) => human(s.at)).join(', ')})`).join('; ');
  const findings = [finding({
    check: 'AUD-03', severity: 'info', area: 'workflow', artifact: 'workflows', location: 'frequency simulation',
    message: `Frequency simulation over ${sim.workflows} workflow(s): a customer who triggers every workflow at the same moment could receive up to ${sim.max_per_day} email(s) in 24 hours, ${sim.max_commercial_per_day} of them commercial${sim.max_per_day ? ` — ${list(sim.window)}` : ''}. ${sim.implied_commercial_cap ? `The declared minimum gap between marketing emails (${sim.min_gap}) implies at most ${sim.implied_commercial_cap} commercial email(s) in 24 hours.` : 'No commercial workflow declares a minimum gap between marketing emails.'} Guards, exit conditions, send windows and the platform's own cap are not applied in this estimate.${sim.skipped.length ? ` Not simulated (invalid step graph): ${sim.skipped.join(', ')}.` : ''}`,
    owner_skill: AUDITOR,
  })];
  if (sim.implied_commercial_cap && sim.max_commercial_per_day > sim.implied_commercial_cap) {
    for (const w of sim.commercial_window.workflows) {
      findings.push(finding({
        check: 'AUD-03', severity: 'warning', area: 'workflow', artifact: `workflows/${w.id}.workflow.json`, location: 'frequency simulation',
        message: `Together with other commercial workflows, this workflow can send ${sim.max_commercial_per_day} commercial emails to one customer within 24 hours (${list(sim.commercial_window)}), more than the ${sim.implied_commercial_cap} that the declared minimum gap of ${sim.min_gap} implies.`,
        recommended_fix: 'Confirm that the target platform enforces the frequency cap at send time, or change the first delays, priority or mutually_exclusive_with through email-workflow-generator.',
        owner_skill: 'email-workflow-generator',
      }));
    }
  }
  return { findings, simulation: sim };
}
