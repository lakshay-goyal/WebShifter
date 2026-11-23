// template build | lint | preview — the templates stage (PRD §14.2, §20; blueprint §3.7).
//   build    compile source.mjml (strict) → email.html, render email.txt from the content file. Records nothing.
//   lint     PRD §20 rules on source, compiled HTML, plain text and fixture renders. The templates stage validator.
//   preview  fixture renders → PNG screenshots under previews/<email_id>/.
import fs from 'node:fs';
import path from 'node:path';
import { UsageError, EnvError, need, listFlag } from '../lib/cli.mjs';
import { storeDir } from '../lib/paths.mjs';
import { findingsResult, countBySeverity } from '../lib/findings.mjs';
import { TIER_BUDGET_BYTES } from '../lib/reserved.mjs';
import { MJML_VERSION } from '../lib/mjml.mjs';
import { listTemplates, loadStoreContext, loadEmailContext, buildEmail, tfinding } from '../lib/template.mjs';
import { lintEmailStatic, renderAndCheck } from '../lib/template-lint.mjs';
import { tryBrowser, openSession, browserChecks, capturePreviews, MOBILE, DESKTOP } from '../lib/template-browser.mjs';

export const meta = {
  summary: 'Build, lint and preview MJML/HTML email templates',
  usage: [
    'template build --store <id> [--email <id>[,<id>…] | --all]',
    'template lint --store <id> [--email <id>[,<id>…]] [--no-browser]',
    'template preview --store <id> [--email <id>[,<id>…]]',
  ],
  booleans: ['no-browser'],
};

function select(store, args) {
  const root = storeDir(store);
  if (!fs.existsSync(root)) throw new UsageError(`Store "${store}" does not exist under the outputs directory. Run: node kit/cli.mjs init ${store} --url <url>`);
  const only = listFlag(args, 'email');
  if (only && args.flags.all) throw new UsageError('Use either --email or --all, not both.');
  const templates = listTemplates(store, only);
  const missing = (only ?? []).filter((id) => !templates.some((t) => t.emailId === id));
  const findings = missing.map((id) => tfinding({ check: 'TPL-03', severity: 'critical', artifact: `templates/${id}`, message: `No source.mjml exists for ${id} (expected templates/${id}/<lang>/source.mjml).`, recommended_fix: 'Write the source from the tier skeleton first (skills/email-template-builder/SKILL.md, step 2).' }));
  return { templates, findings };
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

async function build(args) {
  const store = need(args, 'store');
  const { templates, findings } = select(store, args);
  const sc = loadStoreContext(store);
  const built = [];
  const lines = [];
  for (const t of templates) {
    const res = await buildEmail(sc, t);
    findings.push(...res.findings);
    const tier = loadEmailContext(sc, t).tier;
    built.push({ email_id: t.emailId, lang: t.lang, built: res.built, bytes: res.bytes ?? null, tier, budget_bytes: tier ? TIER_BUDGET_BYTES[tier] : null, wrote: res.wrote });
    lines.push(res.built
      ? `  built ${t.emailId}/${t.lang}: ${kb(res.bytes)}${tier ? ` (${tier} budget ${kb(TIER_BUDGET_BYTES[tier])})` : ''}${res.wrote.length ? '' : ' — unchanged'}`
      : `  FAILED ${t.emailId}/${t.lang}: ${res.findings.filter((f) => f.severity === 'critical').length} error(s); email.html not written`);
  }
  const out = findingsResult(findings, { label: `template build (${built.filter((b) => b.built).length} of ${templates.length} built, MJML ${MJML_VERSION})`, data: { built, mjml_version: MJML_VERSION } });
  out.summary.splice(1, 0, ...(templates.length ? lines : ['  No templates found (templates/<email_id>/<lang>/source.mjml).']));
  if (built.some((b) => b.built)) out.summary.push(`Next: node kit/cli.mjs template lint --store ${store}${listFlag(args, 'email') ? ` --email ${listFlag(args, 'email').join(',')}` : ''}`);
  return out;
}

async function lint(args) {
  const store = need(args, 'store');
  const { templates, findings } = select(store, args);
  const sc = loadStoreContext(store);
  const emails = [];
  let session = null;
  let browser = null;
  let browserState = 'not needed';
  let reason = '';
  if (templates.length) {
    if (args.flags['no-browser']) { browserState = 'skipped'; reason = '--no-browser was given'; } else {
      const b = await tryBrowser();
      browser = b.browser;
      browserState = browser ? 'ran' : 'skipped';
      if (browser) session = openSession(browser, sc);
      else reason = String(b.error?.message ?? 'Chromium is unavailable').split('\n')[0].slice(0, 200);
    }
  }
  try {
    for (const t of templates) {
      const res = await lintEmailStatic(sc, t);
      if (session && res.renders) {
        try { await browserChecks(session, res.renders, res.add.html); } catch (err) {
          res.add.html('TPL-10', 'warning', `Rendered checks could not complete for this email: ${String(err.message).split('\n')[0]}`, { recommended_fix: 'Re-run the lint; if it persists, run node kit/cli.mjs setup.' });
        }
      }
      findings.push(...res.findings);
      const counts = countBySeverity(res.findings);
      const tier = res.ec.tier;
      emails.push({ email_id: t.emailId, lang: t.lang, tier, bytes: res.bytes ?? null, budget_bytes: tier ? TIER_BUDGET_BYTES[tier] : null, ...counts });
    }
  } finally {
    if (session) await session.close();
    if (browser) await browser.close();
  }
  if (templates.length && !session) {
    findings.push(tfinding({
      check: 'TPL-10', severity: 'warning', artifact: 'templates',
      message: `Rendered checks were skipped, not passed: overflow and stacking at ${MOBILE} px (L-02), render without <style> (L-07), layout under the adversarial and optional-missing fixtures (P-07, P-08), measured touch targets (A-05), axe-core (A-03, A-08) and dark-scheme contrast (D-04). Reason: ${reason}.`,
      recommended_fix: 'Run node kit/cli.mjs setup to install Chromium, then lint again.',
    }));
  }
  const out = findingsResult(findings, { label: `template lint (${templates.length} email${templates.length === 1 ? '' : 's'}; rendered checks ${browserState})`, data: { emails, browser: browserState, ...(reason ? { browser_reason: reason } : {}) } });
  out.summary.splice(1, 0, ...emails.map((e) => `  ${e.email_id}/${e.lang}: ${e.bytes ? `${kb(e.bytes)}${e.tier ? ` of ${kb(e.budget_bytes)} (${e.tier})` : ''}` : 'not compiled'} — ${e.critical} critical, ${e.warning} warning, ${e.info} info`));
  if (!templates.length) out.summary.push('  No templates found (templates/<email_id>/<lang>/source.mjml).');
  return out;
}

async function preview(args) {
  const store = need(args, 'store');
  const { templates, findings } = select(store, args);
  const sc = loadStoreContext(store);
  if (!templates.length) return findingsResult(findings, { label: 'template preview (0 emails)', data: { previews: [] } });
  const b = await tryBrowser();
  if (!b.browser) throw b.error instanceof EnvError ? b.error : new EnvError(`Headless Chromium could not launch: ${b.error?.message}`, 'node kit/cli.mjs setup');
  const session = openSession(b.browser, sc);
  const previews = [];
  try {
    for (const t of templates) {
      const file = path.join(sc.root, t.html);
      if (!fs.existsSync(file)) {
        findings.push(tfinding({ check: 'TPL-02', severity: 'critical', artifact: t.html, message: 'email.html does not exist, so there is nothing to preview.', recommended_fix: `Run: node kit/cli.mjs template build --store ${store} --email ${t.emailId}` }));
        continue;
      }
      const ec = loadEmailContext(sc, t);
      const local = [];
      const add = (check, severity, message, extra = {}) => local.push(tfinding({ check, severity, artifact: t.html, message, ...extra }));
      const renders = await renderAndCheck(fs.readFileSync(file, 'utf8'), sc, ec, t, { html: add });
      // Render failures are lint's findings; here they only explain a missing screenshot.
      findings.push(...local.filter((f) => /Rendering with the/.test(f.message)));
      const files = await capturePreviews(session, sc, t, renders);
      previews.push({ email_id: t.emailId, lang: t.lang, files });
    }
  } finally {
    await session.close();
    await b.browser.close();
  }
  const out = findingsResult(findings, { label: `template preview (${previews.length} email${previews.length === 1 ? '' : 's'}, ${previews.reduce((n, p) => n + p.files.length, 0)} screenshots)`, data: { previews, widths: [MOBILE, DESKTOP] } });
  out.summary.splice(1, 0, ...previews.map((p) => `  ${p.email_id}/${p.lang}: ${p.files.length} screenshots in previews/${p.email_id}/ (${MOBILE} px and ${DESKTOP} px, light and dark, plus optional-variables-missing)`));
  out.summary.push('Look at the screenshots: overflow, wrapping buttons, illegible logo, orphaned headings, unreadable dark mode.');
  return out;
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'build') return build(args);
  if (sub === 'lint') return lint(args);
  if (sub === 'preview') return preview(args);
  throw new UsageError(`Unknown template subcommand "${sub ?? ''}". Use build, lint or preview.`);
}
