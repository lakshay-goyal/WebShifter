// handoff check | build — package validated workflows and templates for one target (PRD §21.4). Writes files only:
// there is no push command and no network code behind this command.
import { UsageError, EXIT, need } from '../lib/cli.mjs';
import { listAdapters } from '../adapters/index.mjs';
import { preflight, planPackage, writePackage, TARGET_RE } from '../lib/handoff.mjs';

export const meta = {
  summary: 'Package workflows and templates for a platform: capability gaps, transpiled templates, mappings, guide skeletons',
  usage: ['handoff check --store <id> --target <t>', 'handoff build --store <id> --target <t>'],
};

function gapLines(pkg) {
  const lines = [];
  for (const w of pkg.workflows) {
    lines.push(`  ${w.id}: ${w.gaps.length} gap${w.gaps.length === 1 ? '' : 's'}`);
    for (const g of w.gaps.slice(0, 12)) lines.push(`    ${g.id} ${g.feature} — ${g.detail.slice(0, 160)}${g.detail.length > 160 ? '…' : ''} [${g.workaround ? 'workaround suggested' : 'unresolved'}]`);
    if (w.gaps.length > 12) lines.push(`    … ${w.gaps.length - 12} more (use --json)`);
  }
  for (const x of pkg.excluded) lines.push(`  excluded ${x.kind} ${x.id} — ${x.reason}`);
  return lines;
}

function data(pkg) {
  return {
    store: pkg.store, target: pkg.target, adapter: pkg.caps.adapter, fallback: pkg.caps.fallback, capabilities: pkg.caps,
    workflows: pkg.workflows.map((w) => ({ workflow_id: w.id, emails: w.emails.filter((e) => e.result.ok).map((e) => `${e.email_id}/${e.lang}`), gaps: w.gaps })),
    excluded: pkg.excluded,
    rejected_templates: pkg.rejected.map((r) => ({ email_id: r.email_id, lang: r.lang, errors: r.errors })),
    network_calls: 0,
  };
}

const adapterLine = (pkg) => (pkg.caps.fallback
  ? `No adapter exists for target "${pkg.target}": using the generic adapter (adapters: ${listAdapters().join(', ')}).`
  : `Adapter ${pkg.caps.adapter} (verified ${pkg.caps.verified_on}), template syntax ${pkg.caps.template_syntax}.`);

export async function run({ args }) {
  const sub = args._[0];
  if (sub !== 'check' && sub !== 'build') throw new UsageError(`Usage: ${meta.usage.join(' | ')}`);
  const store = need(args, 'store');
  const target = need(args, 'target');
  if (!TARGET_RE.test(target)) throw new UsageError(`Invalid target "${target}": use lower-case letters, digits and hyphens.`);
  const pre = preflight(store);

  if (sub === 'check') {
    const pkg = planPackage(store, target, { report: pre.report });
    const gaps = pkg.workflows.reduce((n, w) => n + w.gaps.length, 0);
    return {
      code: EXIT.OK,
      summary: [`handoff check ${target}: ${pkg.workflows.length} workflow(s), ${gaps} gap(s), ${pkg.excluded.filter((x) => x.kind === 'workflow').length} excluded. Nothing written.`, adapterLine(pkg), ...gapLines(pkg),
        ...(pre.ok ? [] : [`  note: handoff build would refuse — ${pre.reasons.join('; ')}`])],
      data: { ...data(pkg), preflight: { ok: pre.ok, reasons: pre.reasons } },
    };
  }

  if (!pre.ok) {
    return { code: EXIT.FINDINGS, summary: [`Refused: handoff build ${target} — ${pre.reasons.join('; ')}.`, 'Nothing written.'], data: { store, target, refused: 'preflight', reasons: pre.reasons, network_calls: 0 } };
  }
  const pkg = planPackage(store, target, { report: pre.report });
  const written = writePackage(pkg);
  const kept = Object.entries(written.guides).filter(([, s]) => s === 'kept').map(([n]) => n);
  const gaps = pkg.workflows.reduce((n, w) => n + w.gaps.length, 0);
  return {
    code: EXIT.OK,
    summary: [
      `handoff build ${target}: wrote ${written.dir}/ — ${pkg.workflows.length} workflow(s), ${written.files.filter((f) => f.startsWith('templates/')).length} template file(s), ${written.files.filter((f) => f.startsWith('payloads/')).length} payload(s), ${gaps} gap(s). Network calls: 0.`,
      adapterLine(pkg),
      ...gapLines(pkg),
      ...pkg.rejected.map((r) => `  not transpiled ${r.email_id}/${r.lang} — ${r.errors[0]?.message ?? 'rejected'}`),
      ...(kept.length ? [`  kept (edited since generated, not overwritten): ${kept.join(', ')}`] : []),
      `Next: complete the [[TO-COMPLETE]] lines in the guides, then manifest record --store ${store} --stage handoff --target ${target}`,
    ],
    data: { ...data(pkg), dir: written.dir, files: written.files, guides: written.guides },
  };
}
