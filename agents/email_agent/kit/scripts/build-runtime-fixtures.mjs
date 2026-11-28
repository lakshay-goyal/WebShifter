#!/usr/bin/env node
// Re-export the example packages to agency-email-bundle/v1 and keep the passing bundles as shared contract fixtures
// (agents/contracts/email/fixtures/), then vendor them into both boilerplates.
//
//   node kit/scripts/build-runtime-fixtures.mjs [--check]
//
// 1. examples/northwind-b1 as committed: authored for Klaviyo, so the runtime-profile check rejects every workflow.
//    Reported, no fixture.
// 2. examples/northwind-b1 adapted for the runtime in a temporary copy (northwind-b1-runtime): the RT-* findings are
//    resolved exactly as the workflow generator is told to when plan.runtime_profile is set (see ADAPTATIONS), then
//    export-plugin runs the full kit + runtime validation. This fixture exercises loops, money, order and recovery.
// 3. outputs/heeman (local, git-ignored), when present: export-plugin --only-passing. Its cross-sell and welcome
//    workflows fail RT-12 (store.collection_url is not a runtime built-in): the silent send-time failure.
// Bundles use a fixed generated_at so a rebuild is byte-identical.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACE = path.resolve(KIT, '..');
const CONTRACTS = path.resolve(WORKSPACE, '..', 'contracts');
const FIXTURES = path.join(CONTRACTS, 'email', 'fixtures');
const GENERATED_AT = '2026-11-28T00:00:00.000Z';
const ORDER_EXIT = { id: 'order_placed', description: 'Any new order by the customer stops the sequence.', when: { event_occurred: { event: 'order.placed', since: 'trigger_time', match: { 'customer.id': '$customer.id' } } }, outcome: 'converted' };
const CUSTOMER_ID = { path: 'customer.id', type: 'string', required: true, source: 'customer_profile', pii: 'personal', context: [], example: 'cus_1001' };

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
const runtimeErrorHandling = (scope) => ({ missing_required_variable: 'skip_send_and_exit', send_failure: { retry: { max_attempts: 3, backoff: 'exponential', initial: 'PT1M' }, then: 'exit' }, late_wake: { max_lateness: 'PT6H', then: 'exit' }, idempotency_key: `{workflow_id}:{step_id}:{${scope}.id}` });

/** Runtime adaptations, one per RT finding on the committed example. */
export const ADAPTATIONS = {
  wf_abandoned_checkout(wf) {
    delete wf.trigger.derivation; // RT-03: abandonment uses the client inactivity setting
    delete wf.send_window; // RT-02: quiet hours come from client settings
    delete wf.frequency.min_gap_between_marketing_emails; // RT-02: the global cap comes from client settings
    delete wf.audience.segment; // RT-02
    wf.exit_conditions = [ORDER_EXIT]; // RT-05: only the canonical customer-wide order exit
    wf.variables = wf.variables.filter((v) => !['checkout.email', 'checkout.all_items_unavailable'].includes(v.path)); // RT-12
    if (!wf.variables.some((v) => v.path === 'customer.id')) wf.variables.unshift(CUSTOMER_ID);
    wf.error_handling = runtimeErrorHandling('checkout'); // RT-09
    wf.integration.notes = `${wf.integration.notes ?? ''} Runtime: abandonment derived after the client inactivity setting; quiet hours and the global cap come from client settings; any new order by the customer stops recovery.`.trim();
  },
  wf_order_confirmation(wf) {
    delete wf.priority; // RT-02
    wf.entry.reentry.policy = 'once_per_subject'; // RT-08: one confirmation per order
    wf.error_handling = runtimeErrorHandling('order'); // RT-09
  },
  wf_welcome_series(wf) {
    delete wf.send_window; // RT-02
    delete wf.frequency.min_gap_between_marketing_emails; // RT-02
    wf.exit_conditions = []; // RT-05: consent and suppression are rechecked before every send instead
    wf.error_handling = runtimeErrorHandling('customer'); // RT-09
  },
};
/** RT-14: a line item may have no image; give the thumbnail a hosted fallback. */
const IMAGE_FALLBACK = '{{ item.image_url | url | default: "https://example-store.test/images/placeholder.png" }}';

function exportStore(outputs, store, extra = []) {
  try {
    const out = execFileSync(process.execPath, [path.join(KIT, 'cli.mjs'), 'export-plugin', '--store', store, '--generated-at', GENERATED_AT, '--json', ...extra], { env: { ...process.env, EMAILKIT_OUTPUTS_DIR: outputs }, stdio: 'pipe' });
    return JSON.parse(out.toString());
  } catch (e) {
    return JSON.parse(e.stdout.toString());
  }
}

function main() {
  const check = process.argv.includes('--check');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emailkit-fixtures-'));
  const results = [];
  const written = [];
  try {
    // 1. Committed example, unchanged.
    fs.cpSync(path.join(WORKSPACE, 'examples', 'northwind-b1'), path.join(tmp, 'northwind-b1'), { recursive: true });
    const asIs = exportStore(tmp, 'northwind-b1', ['--only-passing']);
    results.push({ source: 'examples/northwind-b1', exported: asIs.results?.filter((r) => r.exported).map((r) => r.workflow_id) ?? [], failed: asIs.results?.filter((r) => !r.exported).map((r) => r.workflow_id) ?? [] });

    // 2. Runtime-adapted copy.
    const adapted = path.join(tmp, 'northwind-b1-runtime');
    fs.cpSync(path.join(WORKSPACE, 'examples', 'northwind-b1'), adapted, { recursive: true });
    const manifest = readJson(path.join(adapted, 'manifest.json'));
    manifest.store_id = 'northwind-b1-runtime';
    writeJson(path.join(adapted, 'manifest.json'), manifest);
    for (const [id, fn] of Object.entries(ADAPTATIONS)) {
      const f = path.join(adapted, 'workflows', `${id}.workflow.json`);
      const wf = readJson(f);
      fn(wf);
      writeJson(f, wf);
    }
    for (const dir of fs.readdirSync(path.join(adapted, 'templates'))) {
      const f = path.join(adapted, 'templates', dir, 'en', 'email.html');
      fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('{{ item.image_url | url }}', IMAGE_FALLBACK));
    }
    const nw = exportStore(tmp, 'northwind-b1-runtime');
    results.push({ source: 'examples/northwind-b1 (runtime-adapted copy)', exported: nw.results?.filter((r) => r.exported).map((r) => r.workflow_id) ?? [], failed: nw.results?.filter((r) => !r.exported).map((r) => `${r.workflow_id}: ${r.critical.join(' | ')}`) ?? [] });
    if (nw.code === 0) written.push(['northwind-b1-runtime.bundle.json', nw.written]);

    // 3. Local client output, when present.
    const heeman = path.join(WORKSPACE, 'outputs', 'heeman');
    // Client outputs are exported for local checks only; they never become shared fixtures,
    // because the contracts folder is copied into every client boilerplate.
    if (process.env.EMAILKIT_INCLUDE_CLIENT_FIXTURES === '1' && fs.existsSync(heeman)) {
      fs.cpSync(heeman, path.join(tmp, 'heeman'), { recursive: true });
      const h = exportStore(tmp, 'heeman', ['--only-passing']);
      results.push({ source: 'outputs/heeman', exported: h.results?.filter((r) => r.exported).map((r) => r.workflow_id) ?? [], failed: h.results?.filter((r) => !r.exported).map((r) => `${r.workflow_id}: ${r.critical.join(' | ')}`) ?? [] });
      if (h.code === 0) written.push(['heeman.bundle.json', h.written]);
    } else results.push({ source: 'outputs/heeman', skipped: 'not present (git-ignored client output)' });

    fs.mkdirSync(FIXTURES, { recursive: true });
    let drift = false;
    for (const [name, file] of written) {
      const dest = path.join(FIXTURES, name);
      const next = fs.readFileSync(file);
      if (check) { if (!fs.existsSync(dest) || !fs.readFileSync(dest).equals(next)) drift = true; }
      else fs.writeFileSync(dest, next);
    }
    console.log(JSON.stringify({ results, fixtures: written.map(([n]) => `agents/contracts/email/fixtures/${n}`) }, null, 2));
    if (check && drift) { console.error('Fixtures are out of date. Run: node kit/scripts/build-runtime-fixtures.mjs'); process.exitCode = 1; }
    if (!check) execFileSync(process.execPath, [path.join(CONTRACTS, 'sync.mjs')], { stdio: 'inherit' });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
