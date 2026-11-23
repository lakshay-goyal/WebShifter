// Semantic rules for `validate report` (blueprint §3.8 validation checklist; PRD §23.3, §23.4). The audit stage validator:
// a report that fails here cannot be recorded, so the audit stage is never recorded against changed files.
// Pure: reads the report and the files it covers, writes nothing.
//
// | ID     | Severity | Rule                                                                                                 |
// |--------|----------|------------------------------------------------------------------------------------------------------|
// | RPT-01 | critical | Summary counts equal the findings; ready and blocked counts equal the readiness map                  |
// | RPT-02 | critical | Readiness follows from the findings: an artifact with a critical finding is `blocked`, a workflow    |
// |        |          | containing a blocked email is `blocked`, warnings give `ready_with_warnings`; `deployment_ready`     |
// |        |          | is true only when there is no critical finding and nothing is blocked                                |
// | RPT-03 | critical | Every finding is complete: unique ID, message, artifact, owner skill; `blocks_deployment` equals     |
// |        |          | "severity is critical"; `REV-*` findings come from the review pass and only from it                  |
// | RPT-04 | critical | Every skipped check is listed with a reason                                                          |
// | RPT-05 | critical | `covers` equals the current hashes of the audited files (a stale report fails)                       |
// | RPT-06 | critical | `store_id` equals the output directory name                                                          |
import { finding } from '../findings.mjs';
import { REPORT_JSON, computeReadiness, computeSummary, coverDifferences, loadEntities } from '../audit.mjs';

const OWNER = 'email-quality-auditor';

export async function check({ store, root, files, load, schemaInvalid }) {
  const out = [];
  if (!files.includes(REPORT_JSON) || schemaInvalid.has(REPORT_JSON)) return out;
  const report = load(REPORT_JSON);
  if (!report) return out;
  const add = (id, location, message, fix) => out.push(finding({ check: id, severity: 'critical', area: 'package', artifact: REPORT_JSON, location, message, recommended_fix: fix ?? `Run the audit again: node kit/cli.mjs audit --store ${store}`, owner_skill: OWNER }));

  if (report.store_id !== store) add('RPT-06', '/store_id', `The report is for store "${report.store_id}", not "${store}".`);

  // RPT-03 — findings are complete and consistent.
  const ids = new Set();
  report.findings.forEach((f, i) => {
    const at = `/findings/${i}`;
    if (ids.has(f.id)) add('RPT-03', at, `Finding ID ${f.id} appears more than once.`);
    ids.add(f.id);
    if (f.blocks_deployment !== (f.severity === 'critical')) add('RPT-03', at, `Finding ${f.id} is ${f.severity} but blocks_deployment is ${f.blocks_deployment}.`);
    if ((f.source === 'review') !== /^REV-/.test(f.check)) add('RPT-03', at, `Finding ${f.id}: REV-* checks come from the review pass and nothing else does (check ${f.check}, source ${f.source}).`);
    if (f.severity !== 'info' && !String(f.recommended_fix ?? '').trim()) add('RPT-03', at, `Finding ${f.id} (${f.severity}) has no recommended fix.`);
  });

  // RPT-04 — skipped checks carry reasons.
  report.checks.forEach((c, i) => {
    if (c.status === 'skipped' && !String(c.reason ?? '').trim()) add('RPT-04', `/checks/${i}`, `Check "${c.check}" is skipped without a reason. A skipped check is never a pass.`);
  });

  // RPT-05 — the report covers the files as they are now.
  const diffs = coverDifferences(root, report.covers);
  if (diffs.length) {
    add('RPT-05', '/covers', `The report is stale: it does not cover the current files (${diffs.slice(0, 6).map((d) => `${d.path} ${d.state}`).join('; ')}${diffs.length > 6 ? `; … ${diffs.length - 6} more` : ''}).`);
    return out; // readiness of a stale report cannot be compared with the files on disk
  }

  // RPT-01, RPT-02 — counts and readiness follow from the findings.
  const ent = loadEntities(root);
  const expected = computeReadiness(report.findings, ent);
  for (const kind of ['workflows', 'emails']) {
    const have = report.readiness[kind] ?? {};
    for (const id of new Set([...Object.keys(expected[kind]), ...Object.keys(have)])) {
      if (have[id] === expected[kind][id]) continue;
      add('RPT-02', `/readiness/${kind}/${id}`, `Readiness of ${id} is ${have[id] ?? 'not listed'}, but the findings give ${expected[kind][id] ?? 'no such artifact'}.`);
    }
  }
  const sum = computeSummary(report.findings, report.readiness);
  for (const k of ['critical', 'warning', 'info', 'ready_artifacts', 'blocked_artifacts']) {
    if (report.summary[k] !== sum[k]) add('RPT-01', `/summary/${k}`, `summary.${k} is ${report.summary[k]}, but the report contains ${sum[k]}.`);
  }
  if (report.summary.deployment_ready !== sum.deployment_ready) add('RPT-02', '/summary/deployment_ready', `deployment_ready is ${report.summary.deployment_ready}, but the report has ${sum.critical} critical finding(s) and ${sum.blocked_artifacts} blocked artifact(s).`);
  return out;
}
