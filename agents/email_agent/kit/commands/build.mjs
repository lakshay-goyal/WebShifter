// Headless (non-interactive) mode for the agency harness. No chat gates: approvals come from a signed file.
//   build --store <id> --approvals <file> [--out <file>] [--tenant <t>] [--generated-at <ISO>] [--only-passing]
//       verify the signed approvals → record them in the manifest → validate (kit + runtime profile) → export-plugin
//   build sign --store <id> --gate <profile|plan|release> --approver <name> --approvals <file> [--approved-at <ISO>]
//       add or replace one gate approval bound to the current artifact hashes and re-sign the file
// The HMAC key is read from EMAILKIT_APPROVAL_KEY. Give the key to the approval step (the human-facing review screen),
// not to the agent runner: anyone holding it can mint approvals. The interactive mode (manifest approve) is unchanged.
import fs from 'node:fs';
import path from 'node:path';
import { EXIT, need, UsageError } from '../lib/cli.mjs';
import { readJson, writeJson, storeDir } from '../lib/paths.mjs';
import { loadManifest, saveManifest, approvalCoversHash, loadPipeline } from '../lib/manifest.mjs';
import { APPROVALS_SCHEMA, GATES, approvalKey, signApprovals, verifyApprovals } from '../lib/approvals.mjs';
import { exportPluginBundle } from './export-plugin.mjs';
import { gateRefusal } from './manifest.mjs';

export const meta = {
  summary: 'Headless build: signed approvals file → validate → export-plugin (no chat gates)',
  usage: [
    'build --store <id> --approvals <file> [--out <file>] [--tenant <t>] [--generated-at <ISO>] [--only-passing]',
    'build sign --store <id> --gate <profile|plan|release> --approver <name> --approvals <file> [--approved-at <ISO>]',
  ],
  booleans: ['only-passing'],
};

function sign(args) {
  const store = need(args, 'store');
  const gate = need(args, 'gate');
  const approver = need(args, 'approver');
  const file = path.resolve(need(args, 'approvals'));
  if (!GATES.includes(gate)) throw new UsageError(`Unknown gate "${gate}". Gates: ${GATES.join(', ')}`);
  storeDir(store);
  const key = approvalKey();
  const refusal = gateRefusal(store, loadManifest(store), gate);
  if (refusal) return refusal;
  const doc = fs.existsSync(file) ? readJson(file) : { schema: APPROVALS_SCHEMA, version: 1, store_id: store, approvals: [] };
  if (doc.store_id !== store) throw new UsageError(`${file} belongs to store "${doc.store_id}".`);
  const approvedAt = typeof args.flags['approved-at'] === 'string' ? args.flags['approved-at'] : new Date().toISOString();
  if (Number.isNaN(Date.parse(approvedAt))) throw new UsageError('--approved-at must be an ISO 8601 timestamp.');
  const entry = { gate, approver, approved_at: approvedAt, covers_sha256: approvalCoversHash(store, gate) };
  const signed = signApprovals({ ...doc, approvals: [...(doc.approvals ?? []).filter((a) => a.gate !== gate), entry].sort((a, b) => GATES.indexOf(a.gate) - GATES.indexOf(b.gate)) }, key);
  writeJson(file, signed);
  fs.chmodSync(file, 0o600);
  return { code: EXIT.OK, summary: [`Signed gate ${gate} for ${store} by ${approver} (covers ${entry.covers_sha256.slice(0, 12)}…).`], data: { file, approval: entry } };
}

export async function run({ args }) {
  if (args._[0] === 'sign') return sign(args);
  if (args._[0]) throw new UsageError(`Unknown build subcommand "${args._[0]}".`);
  const store = need(args, 'store');
  const file = path.resolve(need(args, 'approvals'));
  const key = approvalKey();
  if (!fs.existsSync(file)) throw new UsageError(`Approvals file not found: ${file}`);
  let doc;
  try { doc = readJson(file); } catch { throw new UsageError(`${file} is not JSON.`); }
  const check = verifyApprovals(doc, key, { store, currentHash: (gate) => approvalCoversHash(store, gate) });
  if (!check.ok) return { code: EXIT.FINDINGS, summary: ['Refused: the approvals file does not authorise this build.', ...check.problems.map((p) => `  ${p}`)], data: { store, refused: 'approvals', problems: check.problems } };

  // Record the signed approvals exactly as an interactive `manifest approve` would, so status and audit agree.
  const manifest = loadManifest(store);
  manifest.approvals ??= {};
  const gates = loadPipeline().approvals;
  for (const a of check.approvals) {
    manifest.approvals[a.gate] = { status: 'approved', by: `${a.approver} (signed approvals file)`, at: new Date(a.approved_at).toISOString(), covers_sha256: a.covers_sha256, covers: gates[a.gate].covers };
  }
  saveManifest(store, manifest);

  const res = await exportPluginBundle({
    store,
    out: typeof args.flags.out === 'string' ? args.flags.out : undefined,
    tenant: typeof args.flags.tenant === 'string' ? args.flags.tenant : undefined,
    generatedAt: typeof args.flags['generated-at'] === 'string' ? args.flags['generated-at'] : undefined,
    onlyPassing: !!args.flags['only-passing'],
    requireApprovals: true,
  });
  return { ...res, summary: [`Approvals verified for ${store}: ${check.approvals.map((a) => `${a.gate} by ${a.approver} at ${a.approved_at}`).join('; ')}.`, ...res.summary], data: { ...res.data, approvals_file: file } };
}
