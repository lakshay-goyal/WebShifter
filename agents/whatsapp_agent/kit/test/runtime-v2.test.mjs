import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePackage } from '../lib/validate.mjs';
import { read, write } from '../lib/files.mjs';
import { buildRuntimeBundle, packageRevision, canonicalJson } from '../lib/bundle.mjs';
import { contractsDirectory, runtimeProfile, conversationVectors } from '../lib/runtime-profile.mjs';
import { checkAllVectors, checkConversationCase } from '../lib/vectors.mjs';
import * as engine from '../lib/runtime-engine.mjs';
import { signApprovals, verifyApprovals, APPROVALS_SCHEMA } from '../lib/approvals.mjs';

const workspace = fileURLToPath(new URL('../../', import.meta.url));
const repo = resolve(workspace, '../..');
const example = resolve(workspace, 'examples/northstar-demo');
const contracts = contractsDirectory();
const shopifyEngine = resolve(repo, 'boilerplate/shopify-boilerplate/apps/admin/app/features/whatsapp-support/whatsapp-chatbot-workflow-engine.mjs');
const wordpressEngine = resolve(repo, 'boilerplate/wordpress-boilerplate/modules/whatsapp-automation/assets/whatsapp-chatbot-workflow-engine.mjs');
function fixture(t) {
  const root = mkdtempSync(resolve(tmpdir(), 'zapo-v2-'));
  t.after(() => rmSync(root, { recursive: true, force: true })); cpSync(example, root, { recursive: true }); return root;
}
const alter = (root, file, fn) => { const v = read(resolve(root, file)); fn(v); write(resolve(root, file), v); };
const codes = root => validatePackage(root).findings.map(f => f.code);

test('parity: the agent simulator engine passes every golden conversation vector', () => {
  const vectors = conversationVectors();
  assert.equal(vectors.runtime_profile, engine.WHATSAPP_RUNTIME_PROFILE);
  assert.ok(vectors.cases.length >= 30);
  assert.deepEqual(checkAllVectors(vectors), []);
});
test('parity: a changed expectation is detected (the runner is not vacuous)', () => {
  const vectors = conversationVectors();
  const broken = structuredClone(vectors.cases.find(c => c.id === 'stop_confirmation_from_bundle'));
  broken.steps[1].expect.outgoing = [];
  assert.equal(checkConversationCase(vectors, broken).length, 1);
});
test('parity: the vendored engine is byte-identical to the Shopify and WordPress copies', t => {
  const mine = readFileSync(new URL('../lib/runtime-engine.mjs', import.meta.url), 'utf8');
  for (const file of [shopifyEngine, wordpressEngine]) {
    if (!existsSync(file)) { t.diagnostic(`${file} absent; skipped`); continue; }
    assert.equal(readFileSync(file, 'utf8'), mine, `${file} drifted; copy the Shopify engine into kit/lib/runtime-engine.mjs`);
  }
});
test('vector file is reproducible from the generator', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/build-conversation-vectors.mjs', import.meta.url)), '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});
test('validator limits follow the runtime profile (ids 80, keywords 40, auto steps 50)', t => {
  const profile = runtimeProfile();
  assert.equal(profile.limits.id_length, 80);
  let root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => { g.max_auto_steps = 51; });
  assert.ok(codes(root).includes('SHAPE'));
  root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => { g.keywords.menu.push('m'.repeat(41)); });
  assert.ok(codes(root).includes('SHAPE'));
  root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => { g.nodes.find(n => n.id === 'faq').id = 'f'.repeat(81); });
  assert.ok(codes(root).includes('SHAPE'));
});
test('decision nodes need unavailable; handoff copy cannot use runtime variables', t => {
  let root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => {
    g.nodes.push({ id: 'billing_route', type: 'decision', outcomes: { approved: 'human' } });
    g.nodes.find(n => n.id === 'billing_menu').options[1].to = 'billing_route';
  });
  assert.ok(codes(root).includes('FAILURE_PATH'));
  root = fixture(t);
  alter(root, 'messages/catalogue.json', m => {
    const human = m.messages.find(x => x.id === 'human' && x.locale === 'en');
    human.body = 'Hi {{first}}, a person will help.'; human.fact_ids = [];
    human.variables = [{ name: 'first', source: 'runtime', runtime_key: 'customer.first_name', example: 'Asha', max_length: 40, sensitive: false }];
  });
  assert.ok(codes(root).includes('HANDOFF'));
});
test('runtime keys must be runtime-profile variables and lookups must match the adapter contract', t => {
  let root = fixture(t);
  alter(root, 'messages/catalogue.json', m => { for (const x of m.messages.filter(x => x.id === 'order_result')) x.variables[0].runtime_key = 'verified_order.display_status'; });
  assert.ok(codes(root).includes('RUNTIME_VARIABLE'));
  root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => { g.nodes.find(n => n.id === 'order_status').outcomes.unauthorized = 'human'; });
  assert.ok(codes(root).includes('RUNTIME_LOOKUP'));
  root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => { g.nodes.find(n => n.id === 'order_status').inputs.order_number = 'nothing'; });
  assert.ok(codes(root).includes('RUNTIME_LOOKUP'));
  root = fixture(t);
  alter(root, 'tests/scenarios.json', s => { s.cases[0].mocks = { order_status: 'success' }; });
  assert.ok(codes(root).includes('SHAPE'));
  root = fixture(t);
  alter(root, 'workflows/chatbot.json', g => { g.nodes.find(n => n.id === 'issue_summary').capture.field = 'otp_code'; });
  assert.ok(codes(root).includes('PRIVACY'));
});
test('exporter output equals the Shopify plugin exporter plus an optional meta block', t => {
  const data = validatePackage(example).data;
  const bundle = buildRuntimeBundle(data, { tenant: 'northstar-demo', generatedAt: '2027-01-04T06:00:00.000Z' });
  assert.deepEqual(Object.keys(bundle.meta).sort(), ['agent', 'generated_at', 'package_revision', 'runtime_profile', 'tenant']);
  assert.equal(bundle.meta.package_revision, packageRevision(bundle));
  assert.match(bundle.meta.package_revision, /^sha256:[a-f0-9]{64}$/);
  assert.equal(engine.validateWhatsAppChatbotWorkflowPackage(bundle).meta.runtime_profile, 'whatsapp/2');
  const script = resolve(repo, 'boilerplate/shopify-boilerplate/scripts/whatsapp-automation-export.mjs');
  if (!existsSync(script)) { t.diagnostic('Shopify exporter absent; skipped'); return; }
  const dir = mkdtempSync(resolve(tmpdir(), 'zapo-export-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = resolve(dir, 'bundle.json');
  const run = spawnSync(process.execPath, [script, example, out], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const { meta: _meta, ...withoutMeta } = bundle;
  assert.equal(canonicalJson(read(out)), canonicalJson(withoutMeta));
});
test('signed approvals verify, and tampering, wrong keys and superseded packages fail', () => {
  const key = 'k'.repeat(40);
  const doc = signApprovals({ schema: APPROVALS_SCHEMA, version: 1, client_id: 'acme',
    approvals: [{ gate: 'design', approver: 'Jane Doe', approved_at: '2027-01-04T06:00:00Z', covers_sha256: 'a'.repeat(64) }] }, key);
  assert.ok(verifyApprovals(doc, key, { client: 'acme', digest: 'a'.repeat(64) }).ok);
  assert.ok(!verifyApprovals(doc, 'x'.repeat(40), { client: 'acme', digest: 'a'.repeat(64) }).ok);
  assert.ok(!verifyApprovals({ ...doc, client_id: 'other' }, key, { client: 'other', digest: 'a'.repeat(64) }).ok);
  const superseded = verifyApprovals(doc, key, { client: 'acme', digest: 'b'.repeat(64) });
  assert.ok(superseded.problems.some(p => p.includes('superseded')));
});
test('headless build: validate, record, verify signed approval, write a validated bundle', t => {
  const root = mkdtempSync(resolve(tmpdir(), 'zapo-build-')); t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of ['kit', 'skills', 'docs', 'examples', 'evals']) cpSync(resolve(workspace, path), resolve(root, path), { recursive: true });
  const env = { ...process.env, AGENCY_CONTRACTS_DIR: contracts, WHATSAPP_AGENT_APPROVAL_KEY: 'test-only-signing-key-0123456789abcdef' };
  const cli = (...args) => {
    const run = spawnSync(process.execPath, [resolve(root, 'kit/cli.mjs'), ...args, '--json'], { encoding: 'utf8', cwd: root, env });
    return { code: run.status, output: JSON.parse(run.stdout) };
  };
  assert.equal(cli('init', 'acme').code, 0);
  const client = resolve(root, 'outputs/acme');
  cpSync(example, client, { recursive: true });
  write(resolve(client, 'manifest.json'), { version: '1.0.0', client_id: 'acme', stages: {}, review: null });
  assert.equal(cli('build', '--client', 'acme', '--approvals', 'missing.json').code, 1);
  const approve = cli('approve', '--client', 'acme', '--by', 'Fixture approver');
  assert.equal(approve.code, 0, JSON.stringify(approve.output));
  const built = cli('build', '--client', 'acme', '--approvals', approve.output.approvals, '--out', 'dist/acme.json');
  assert.equal(built.code, 0, JSON.stringify(built.output));
  assert.equal(built.output.status, 'validated');
  const bundle = read(resolve(root, 'dist/acme.json'));
  assert.equal(bundle.meta.tenant, 'acme'); assert.equal(bundle.meta.package_revision, built.output.package_revision);
  assert.equal(read(resolve(client, 'manifest.json')).review.via, 'signed_approval');
  assert.equal(cli('build', '--client', 'acme', '--approvals', approve.output.approvals, '--out', 'dist/acme.json').code, 1); // no overwrite
  // A changed package supersedes the approval.
  alter(client, 'business-profile.json', p => { p.voice = 'Changed after approval'; });
  const stale = cli('build', '--client', 'acme', '--approvals', approve.output.approvals, '--out', 'dist/acme-2.json');
  assert.equal(stale.code, 1); assert.ok(stale.output.problems.some(p => p.includes('superseded')));
  // Tampered approval file.
  const forged = read(approve.output.approvals); forged.approvals[0].approver = 'Someone else';
  writeFileSync(resolve(root, 'forged.json'), JSON.stringify(forged));
  assert.ok(cli('build', '--client', 'acme', '--approvals', 'forged.json').output.problems.some(p => p.includes('signature')));
  // No key: refuse.
  const nokey = spawnSync(process.execPath, [resolve(root, 'kit/cli.mjs'), 'approve', '--client', 'acme', '--by', 'x', '--json'], { encoding: 'utf8', cwd: root, env: { ...env, WHATSAPP_AGENT_APPROVAL_KEY: '' } });
  assert.equal(nokey.status, 1); assert.match(JSON.parse(nokey.stdout).error, /WHATSAPP_AGENT_APPROVAL_KEY/);
});
test('eval runner executes every deterministic check in evals/cases.json', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../cli.mjs', import.meta.url)), 'eval', '--json'], { encoding: 'utf8' });
  const result = JSON.parse(run.stdout);
  assert.equal(run.status, 0, JSON.stringify(result.results?.filter(r => !r.ok)));
  assert.ok(result.total >= 12); assert.equal(result.passed, result.total);
});
test('--help and help print usage instead of failing', () => {
  for (const flag of ['--help', '-h', 'help']) {
    const run = spawnSync(process.execPath, [fileURLToPath(new URL('../cli.mjs', import.meta.url)), flag], { encoding: 'utf8' });
    assert.equal(run.status, 0); assert.match(run.stdout, /node kit\/cli\.mjs build/);
  }
});
test('contract fixture is the current agent export of the example (refresh it with export when the example changes)', () => {
  const fixture = read(resolve(contracts, 'whatsapp/fixtures/northstar-demo.bundle.json'));
  const fresh = buildRuntimeBundle(validatePackage(example).data, { tenant: fixture.meta.tenant, generatedAt: fixture.meta.generated_at });
  assert.equal(canonicalJson(fixture), canonicalJson(fresh));
});
