// audit --store <id> [--only <ids>]   — run every deterministic check read-only; write the two report files only.
// audit review --store <id> --email <id> [--lang <lang>] [--answered <n>] [--finding "<check>|<severity>|<location>|<message>|<fix>|<owner skill>"]…
//                                      — record the model review pass for one email (no --finding = reviewed clean).
// The audit never edits, regenerates or fixes an artifact. It reuses the stage validators (`validate <family>`,
// `template lint`) and adds the package-level checks in kit/lib/audit-checks.mjs. See kit/lib/audit-catalogue.mjs for IDs.
import fs from 'node:fs';
import path from 'node:path';
import { EXIT, UsageError, need, listFlag, runCommand } from '../lib/cli.mjs';
import { storeDir, globStore } from '../lib/paths.mjs';
import { hashFile } from '../lib/hash.mjs';
import { finding, findingsResult } from '../lib/findings.mjs';
import { loadManifest, loadPipeline } from '../lib/manifest.mjs';
import { validateFamily } from './validate.mjs';
import { AUDITOR, CHECK_GROUPS, REVIEW_CHECKS, OWNER_AREA } from '../lib/audit-catalogue.mjs';
import {
  REPORT_JSON, REPORT_MD, attribute, contentFilesOf, coverDifferences, currentReviewRecords, diffHashes, finalizeReport,
  hashStore, indicators, loadEntities, loadReport, reviewedContentHash, writeReport,
} from '../lib/audit.mjs';
import { checkCompleteness, checkFrequency, checkProtectedFacts, scanSecrets } from '../lib/audit-checks.mjs';

export const meta = {
  summary: 'Read-only audit: run every deterministic check, write the validation report',
  usage: [
    'audit --store <id> [--only <workflow or email ids>]',
    'audit review --store <id> --email <email_id> [--lang <lang>] [--answered <n>] [--finding "<REV id>|<severity>|<location>|<message>|<recommended fix>|<owner skill>"]…',
  ],
};

const emailOf = (artifact) => /(?:^content\/|^templates\/|^previews\/)(em_[a-z0-9_]+)/.exec(artifact ?? '')?.[1] ?? null;

function integrityLine(before, root) {
  const changed = diffHashes(before, hashStore(root));
  return {
    changed,
    line: changed.length
      ? `Integrity: FAILED — ${changed.length} file(s) other than the two reports changed during the audit: ${changed.slice(0, 8).join(', ')}`
      : `Integrity: ${Object.keys(before).length} file(s) hashed before and after; nothing but the two report files changed.`,
  };
}

function resultFor(store, report, label, extra, lines) {
  const out = findingsResult(report.findings, { label, max: 25, data: { store, summary: report.summary, readiness: report.readiness, checks: report.checks, review: report.review, report: REPORT_JSON, ...extra } });
  out.summary.splice(1, 0, ...lines);
  return out;
}

function overviewLines(report) {
  const states = [...Object.entries(report.readiness.workflows), ...Object.entries(report.readiness.emails)];
  const n = (s) => states.filter(([, v]) => v === s).length;
  const blocked = states.filter(([, v]) => v === 'blocked').map(([k]) => k);
  const skipped = report.checks.filter((c) => c.status === 'skipped');
  return [
    `Deployment ready: ${report.summary.deployment_ready ? 'yes' : 'no'} · ${n('ready')} ready, ${n('ready_with_warnings')} ready with warnings, ${n('blocked')} blocked (workflows and emails)`,
    ...(blocked.length ? [`Blocked: ${blocked.join(', ')}`] : []),
    `Checks: ${report.checks.length - skipped.length} run, ${skipped.length} skipped${skipped.length ? ` (${skipped.map((c) => c.check).join(', ')}) — a skipped check is not a pass` : ''}`,
    `Review pass: ${report.review.status}`,
  ];
}

async function audit(args) {
  const store = need(args, 'store');
  const root = storeDir(store);
  const manifest = loadManifest(store);
  const only = listFlag(args, 'only');
  const before = hashStore(root);
  const previous = loadReport(store);
  const findings = [];
  const checks = [];
  const skip = (check, reason, affects = null) => {
    checks.push({ check, status: 'skipped', reason });
    if (affects) findings.push(finding({ check: 'AUD-04', severity: 'warning', area: 'package', artifact: affects, location: check, message: `Check group "${check}" could not run: ${reason} It is skipped, not passed.`, recommended_fix: 'Fix the cause (node kit/cli.mjs setup for a missing dependency) and run the audit again.', owner_skill: AUDITOR }));
  };

  // 1. Stage validators, reused as they are.
  for (const g of CHECK_GROUPS.filter((x) => x.family)) {
    const glob = loadPipeline().families[g.family].map((s) => s.glob).join(', ');
    try {
      const res = await validateFamily(store, g.family);
      if (!res.files.length) { skip(g.check, `No file exists (${glob}).`); continue; }
      findings.push(...res.findings);
      checks.push({ check: g.check, status: 'run' });
    } catch (err) { skip(g.check, `The validator failed: ${String(err.message).split('\n')[0]}.`, glob.split('/')[0].replace(/\..*$/, '') || null); }
  }

  // 2. Template lint through the command, so the audit sees exactly what the templates stage sees.
  const htmlFiles = globStore(root, 'templates/*/*/email.html');
  if (!globStore(root, 'templates/*/*/source.mjml').length) {
    skip('templates', 'No template source exists (templates/<email_id>/<lang>/source.mjml).');
    skip('templates-rendered', 'No template source exists.');
  } else {
    let lint = null;
    try { lint = await runCommand(['template', 'lint', '--store', store]); } catch (err) { lint = { code: EXIT.ENV, summary: [String(err.message).split('\n')[0]], findings: [], data: {} }; }
    if (lint.code >= EXIT.ENV) {
      skip('templates', `template lint could not run: ${lint.summary[0] ?? 'unknown error'}.`, 'templates');
      skip('templates-rendered', 'template lint could not run.');
    } else {
      findings.push(...lint.findings);
      checks.push({ check: 'templates', status: 'run' });
      if (lint.data.browser === 'ran') checks.push({ check: 'templates-rendered', status: 'run' });
      else skip('templates-rendered', `${lint.data.browser_reason ?? 'The headless browser was not available'}. The lint reports this as TPL-10.`);
    }
  }

  // 3. Package-level checks.
  const ent = loadEntities(root);
  findings.push(...checkCompleteness(root, ent, findings, store));
  checks.push({ check: 'completeness', status: 'run' });
  if (fs.existsSync(path.join(root, 'business-profile.json')) && globStore(root, 'content/*.content.json').length) {
    findings.push(...checkProtectedFacts(root, ent));
    checks.push({ check: 'protected-facts', status: 'run' });
  } else skip('protected-facts', 'Needs the business profile and at least one content file.');
  findings.push(...scanSecrets(root));
  checks.push({ check: 'secrets', status: 'run' });
  const freq = checkFrequency(root);
  if (freq.simulation) { findings.push(...freq.findings); checks.push({ check: 'frequency', status: 'run' }); } else skip('frequency', 'No workflow file exists.');

  // 4. Link and image results are kept only while every compiled template is unchanged since `links check` ran.
  const prevCheck = (name) => previous?.checks?.find((c) => c.check === name);
  const htmlUnchanged = htmlFiles.length > 0 && htmlFiles.every((rel) => previous?.covers?.[rel] === hashFile(path.join(root, rel)))
    && Object.keys(previous?.covers ?? {}).filter((p) => p.endsWith('/email.html')).length === htmlFiles.length;
  for (const [name, id] of [['links', 'K-03'], ['images', 'I-06']]) {
    if (!htmlFiles.length) skip(name, 'No compiled template exists.');
    else if (prevCheck(name)?.status === 'run' && htmlUnchanged) {
      findings.push(...previous.findings.filter((f) => f.check === id && f.source === 'deterministic' && /\/email\.html$/.test(f.artifact)));
      checks.push({ check: name, status: 'run' });
    } else if (prevCheck(name)?.status === 'run') skip(name, `Compiled templates changed since the last links check. Run: node kit/cli.mjs links check --store ${store}`);
    else skip(name, `Needs network access. Run: node kit/cli.mjs links check --store ${store}`);
  }

  // 5. Review findings survive only while the reviewed content (and, for template findings, the compiled HTML) is unchanged.
  const records = currentReviewRecords(root, previous?.review?.emails);
  for (const f of previous?.findings ?? []) {
    if (f.source !== 'review' || !records[emailOf(f.artifact)]) continue;
    if (f.artifact.startsWith('templates/') && (!fs.existsSync(path.join(root, f.artifact)) || previous.covers?.[f.artifact] !== hashFile(path.join(root, f.artifact)))) continue;
    findings.push(f);
  }
  checks.push({ check: 'review', status: 'skipped' });

  // 6. Scope: a partial audit keeps package-level findings and those of the named workflows and emails.
  let kept = findings;
  if (only) {
    const emails = ent.emails.filter((id) => only.includes(id) || only.includes(ent.workflowOf[id]));
    const workflows = ent.workflows.filter((id) => only.includes(id) || emails.some((em) => ent.workflowOf[em] === id));
    if (!emails.length && !workflows.length) throw new UsageError(`--only matches no workflow or email of this store: ${only.join(', ')}`);
    kept = findings.filter((f) => {
      const at = attribute(f, ent);
      return (!at.emails.length && !at.workflows.length) || at.emails.some((id) => emails.includes(id)) || at.workflows.some((id) => workflows.includes(id));
    });
    checks.push({ check: 'scope', status: 'skipped', reason: `Limited to ${only.join(', ')}. Other workflows and emails were not audited, so this report cannot confer deployment readiness or be recorded.` });
  }

  const report = finalizeReport(root, { store_id: store, package_revision: manifest.package_revision ?? 0, findings: kept, checks, review: { emails: records } }, { only });
  writeReport(store, report);
  const integrity = integrityLine(before, root);
  const out = resultFor(store, report, `audit${only ? ` (only ${only.join(', ')})` : ''}`, { integrity: { unchanged: !integrity.changed.length, changed: integrity.changed, files: Object.keys(before).length }, frequency: freq.simulation && { max_per_day: freq.simulation.max_per_day, max_commercial_per_day: freq.simulation.max_commercial_per_day, implied_commercial_cap: freq.simulation.implied_commercial_cap }, indicators: indicators(root) },
    [...overviewLines(report), integrity.line, `Wrote ${REPORT_JSON} and ${REPORT_MD} (package revision ${report.package_revision}).`]);
  if (integrity.changed.length) out.code = EXIT.FINDINGS;
  return out;
}

/** Split "a|b|c" on unescaped bars; `\|` is a literal bar. */
const splitBars = (s) => s.split(/(?<!\\)\|/).map((p) => p.replace(/\\\|/g, '|').trim());

function review(args, argv) {
  const store = need(args, 'store');
  const emailId = need(args, 'email');
  const root = storeDir(store);
  const lang = typeof args.flags.lang === 'string' ? args.flags.lang : null;
  const report = loadReport(store);
  if (!report) return { code: EXIT.FINDINGS, summary: [`Refused: there is no validation report for ${store}. Run: node kit/cli.mjs audit --store ${store}`], data: { refused: 'no_report' } };
  const stale = coverDifferences(root, report.covers);
  if (stale.length) return { code: EXIT.FINDINGS, summary: [`Refused: the validation report does not cover the current files (${stale.slice(0, 5).map((d) => `${d.path} ${d.state}`).join('; ')}${stale.length > 5 ? '; …' : ''}). Run the audit again, then record the review.`], data: { refused: 'stale_report', differences: stale } };
  const files = contentFilesOf(root, emailId);
  if (!files.length) throw new UsageError(`No content file exists for ${emailId} (content/${emailId}.<lang>.content.json).`);
  const contentFile = lang ? `content/${emailId}.${lang}.content.json` : files[0];
  if (!files.includes(contentFile)) throw new UsageError(`No content file ${contentFile}. Languages present: ${files.map((f) => f.split('.')[1]).join(', ')}`);
  const fileLang = contentFile.split('.')[1];

  const raw = [];
  argv.forEach((a, i) => { if (a === '--finding') raw.push(argv[i + 1]); else if (a.startsWith('--finding=')) raw.push(a.slice('--finding='.length)); });
  const skills = new Set(loadPipeline().stages.map((s) => s.skill));
  const added = raw.map((text) => {
    const parts = splitBars(String(text ?? ''));
    if (parts.length !== 6) throw new UsageError(`--finding needs six parts separated by "|": <check>|<severity>|<location>|<message>|<recommended fix>|<owner skill> (found ${parts.length}; write a literal bar as \\|).`);
    const [check, severity, location, message, fix, owner] = parts;
    if (!REVIEW_CHECKS[check]) throw new UsageError(`Unknown review check "${check}". Use one of: ${Object.keys(REVIEW_CHECKS).join(', ')}.`);
    if (!['critical', 'warning', 'info'].includes(severity)) throw new UsageError(`Severity must be critical, warning or info (found "${severity}").`);
    if (!message) throw new UsageError('A review finding needs a message.');
    if (!skills.has(owner)) throw new UsageError(`Owner skill "${owner}" is not a skill of this pipeline: ${[...skills].join(', ')}.`);
    const html = `templates/${emailId}/${fileLang}/email.html`;
    const artifact = owner === 'email-template-builder' && fs.existsSync(path.join(root, html)) ? html : contentFile;
    return finding({ check, severity, area: OWNER_AREA[owner] ?? 'content', artifact, location, message, recommended_fix: fix, owner_skill: owner, source: 'review' });
  });

  const before = hashStore(root);
  const answered = args.flags.answered === undefined ? null : Number(args.flags.answered);
  if (answered !== null && (!Number.isInteger(answered) || answered < 0)) throw new UsageError('--answered takes the number of checklist questions answered.');
  const records = { ...(report.review?.emails ?? {}) };
  records[emailId] = { content_sha256: reviewedContentHash(root, emailId, lang), ...(lang ? { lang } : {}), ...(answered !== null ? { questions_answered: answered } : {}) };
  const findings = [...report.findings.filter((f) => !(f.source === 'review' && emailOf(f.artifact) === emailId)), ...added];
  const next = finalizeReport(root, { ...report, findings, review: { emails: records } });
  writeReport(store, next);
  const integrity = integrityLine(before, root);
  const out = resultFor(store, next, `audit review ${emailId}${lang ? ` (${lang})` : ''}: ${added.length ? `${added.length} review finding(s) recorded` : 'reviewed clean'}; report now`, { email: emailId, recorded: added.map((f) => f.id), integrity: { unchanged: !integrity.changed.length, changed: integrity.changed } },
    [...overviewLines(next), integrity.line, `Email ${emailId}: ${next.readiness.emails[emailId] ?? 'not in the plan'}.`]);
  out.code = integrity.changed.length ? EXIT.FINDINGS : EXIT.OK;
  return out;
}

export async function run({ args, argv = [] }) {
  const sub = args._[0];
  if (sub === undefined) return audit(args);
  if (sub === 'review') return review(args, argv);
  throw new UsageError(`Unknown audit subcommand "${sub}". Use: audit --store <id>, or audit review.`);
}
