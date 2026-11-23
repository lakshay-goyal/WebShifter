// links check --store <id> — resolve static links (K-03) and record image weight (I-06) of the compiled templates, then
// merge the results into reports/validation-report.json. Needs network access; the audit itself never makes requests.
import { EXIT, UsageError, EnvError, need } from '../lib/cli.mjs';
import { storeDir } from '../lib/paths.mjs';
import { countBySeverity } from '../lib/findings.mjs';
import { loadReport, writeReport, finalizeReport, coverDifferences, REPORT_JSON } from '../lib/audit.mjs';
import { collectUrls, probeAll, linkFindings, mergeIntoReport } from '../lib/links.mjs';

export const meta = {
  summary: 'Resolve static links and record image weight of compiled templates (needs network)',
  usage: ['links check --store <id>'],
};

const refusal = (store, reason) => ({
  code: EXIT.FINDINGS,
  summary: [`links check refused: ${reason}`, `Run the audit first: node kit/cli.mjs audit --store ${store}`],
  data: { store, refused: true, reason },
});

async function check(store) {
  const root = storeDir(store);
  const report = loadReport(store);
  if (!report) return refusal(store, `${REPORT_JSON} is missing or unreadable.`);
  const stale = coverDifferences(root, report.covers);
  if (stale.length) return refusal(store, `the validation report is stale — ${stale.length} file(s) differ from what it covers.`);

  const emails = collectUrls(root);
  const linkUrls = new Set(emails.flatMap((e) => e.links));
  const imageUrls = new Set(emails.flatMap((e) => e.images));
  const all = [...new Set([...linkUrls, ...imageUrls])].sort();
  const results = await probeAll(all, imageUrls);
  if (all.length && [...results.values()].every((r) => r.error)) {
    throw new EnvError(`No static URL could be reached (${all.length} tried; first error: ${results.get(all[0]).error}). `
      + `There appears to be no network access; ${REPORT_JSON} was not changed.`, `node kit/cli.mjs links check --store ${store}   (with network access)`);
  }

  const findings = linkFindings(emails, results);
  const next = finalizeReport(root, mergeIntoReport(report, findings));
  writeReport(store, next);

  const failed = [...results.values()].filter((r) => !r.ok);
  const c = countBySeverity(findings);
  const lines = [
    `Templates: ${emails.length} · static links: ${linkUrls.size} · static images: ${imageUrls.size} · distinct URLs requested: ${all.length}`,
    all.length ? `Resolved: ${all.length - failed.length} · failed: ${failed.length}` : 'No static URL to check: the link and image checks ran with nothing to check.',
    ...failed.slice(0, 20).map((r) => `  ${r.status ?? 'error'}  ${r.url}${r.error ? `  (${r.error})` : ''}`),
    `K-03/I-06 findings: ${c.warning} warning(s), ${c.info} info`,
    `Updated ${REPORT_JSON}: ${next.summary.critical} critical, ${next.summary.warning} warning(s); deployment ready: ${next.summary.deployment_ready ? 'yes' : 'no'}`,
  ];
  return { code: EXIT.OK, summary: lines, findings, data: { store, urls: all.length, failed: failed.map((r) => r.url), summary: next.summary } };
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'check') return check(need(args, 'store'));
  throw new UsageError(`Unknown links subcommand "${sub ?? ''}". Usage: ${meta.usage[0]}`);
}
