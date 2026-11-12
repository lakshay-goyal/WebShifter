// Incremental behaviour (PRD §17.4, AC-10) on the fully built fixture, through the real commands.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { makeFullStore } from './helpers.mjs';
import { globStore } from '../lib/paths.mjs';
import { sha256 } from '../lib/hash.mjs';
import fs from 'node:fs';

const states = (s) => {
  const plan = s.cli('manifest', 'plan', '--store', s.store, '--mode', 'full', '--json').json;
  const map = Object.fromEntries(plan.stages.flatMap((st) => st.artifacts).map((a) => [a.path, a.state]));
  return { plan, of: (p) => map[p] ?? 'current', notCurrent: Object.keys(map) };
};
const hashes = (s, glob) => Object.fromEntries(globStore(s.root, glob).map((f) => [f, sha256(fs.readFileSync(path.join(s.root, f)))]));
const MODEL_AUTHORED = ['content/*.content.json', 'templates/*/*/source.mjml', 'workflows/*.workflow.json', 'plan/email-plan.json', 'business-profile.json', 'design/brand.tokens.json'];

test('changing an email token rebuilds every email.html and no model-authored file', () => {
  const s = makeFullStore();
  const authoredBefore = Object.assign({}, ...MODEL_AUTHORED.map((g) => hashes(s, g)));
  const htmlBefore = hashes(s, 'templates/*/*/email.html');
  const tokens = s.readJson('design/email.tokens.json');
  tokens.font.body.$value = ['Verdana', 'Geneva', 'sans-serif'];
  s.writeJson('design/email.tokens.json', tokens);

  const st = states(s);
  assert.equal(st.of('design/email.tokens.json'), 'modified');
  assert.equal(st.of('design/theme.mjml'), 'stale_mechanical');
  for (const f of Object.keys(htmlBefore)) assert.equal(st.of(f), 'stale_mechanical', f);
  for (const f of Object.keys(authoredBefore)) assert.equal(st.of(f), 'current', `${f} must not be stale`);
  for (const f of globStore(s.root, 'templates/*/*/email.txt')) assert.equal(st.of(f), 'current', f);
  assert.ok(!st.notCurrent.some((p) => st.of(p) === 'stale_authoring'), 'a token change creates no authoring work');

  // Mechanical rebuild: no model involvement.
  for (const args of [['tokens', 'theme'], ['manifest', 'record', '--stage', 'design'], ['template', 'build', '--all'], ['manifest', 'record', '--stage', 'templates']]) {
    const r = s.cli(...args, '--store', s.store);
    assert.equal(r.code, 0, `${args.join(' ')}\n${r.stdout}${r.stderr}`);
  }
  assert.deepEqual(Object.assign({}, ...MODEL_AUTHORED.map((g) => hashes(s, g))), authoredBefore, 'no model-authored file changed');
  const htmlAfter = hashes(s, 'templates/*/*/email.html');
  for (const f of Object.keys(htmlBefore)) assert.notEqual(htmlAfter[f], htmlBefore[f], `${f} was rebuilt`);
  assert.ok(fs.readFileSync(path.join(s.root, Object.keys(htmlAfter)[0]), 'utf8').includes('Verdana'));
  const after = states(s);
  for (const stage of ['design', 'templates']) assert.equal(after.plan.stages.find((x) => x.id === stage).status, 'complete');
  s.cleanup();
});

test('changing one workflow delay marks no content or template stale', () => {
  const s = makeFullStore();
  const wf = s.readJson('workflows/wf_abandoned_checkout.workflow.json');
  wf.steps.find((x) => x.id === 'wait_1').duration = 'PT4H';
  s.writeJson('workflows/wf_abandoned_checkout.workflow.json', wf);
  const st = states(s);
  assert.equal(st.of('workflows/wf_abandoned_checkout.workflow.json'), 'modified');
  for (const f of [...globStore(s.root, 'content/*.content.json'), ...globStore(s.root, 'templates/*/*/*')]) assert.equal(st.of(f), 'current', f);
  assert.equal(st.of('plan/email-plan.json'), 'current');
  // The hand-edited workflow is valid as it stands: it is re-recorded, and content and templates are still current.
  assert.equal(s.cli('manifest', 'record', '--store', s.store, '--stage', 'workflows').code, 0);
  const after = states(s);
  for (const stage of ['workflows', 'copy', 'templates']) assert.equal(after.plan.stages.find((x) => x.id === stage).status, 'complete', stage);
  s.cleanup();
});

test('changing a cited fact makes only the citing content stale, behind the profile gate', () => {
  const s = makeFullStore();
  const profile = s.readJson('business-profile.json');
  profile.facts.find((f) => f.id === 'fact_returns_window').value = 'Returns accepted within 45 days of delivery for unopened items.';
  s.writeJson('business-profile.json', profile);
  let st = states(s);
  assert.equal(st.plan.gates.profile, 'superseded');
  assert.equal(st.of('content/em_abandoned_checkout_1.en.content.json'), 'blocked_on_approval');
  assert.equal(st.of('content/em_abandoned_checkout_2.en.content.json'), 'current');
  assert.equal(st.of('plan/email-plan.json'), 'current');
  s.cli('manifest', 'record', '--store', s.store, '--stage', 'discovery');
  s.cli('manifest', 'approve', '--store', s.store, '--gate', 'profile', '--by', 'test');
  st = states(s);
  assert.equal(st.of('content/em_abandoned_checkout_1.en.content.json'), 'stale_authoring');
  assert.equal(st.of('templates/em_abandoned_checkout_1/en/source.mjml'), 'stale_authoring');
  for (const f of ['content/em_abandoned_checkout_2.en.content.json', 'content/em_order_confirmation_1.en.content.json', 'templates/em_order_confirmation_1/en/source.mjml', 'templates/em_abandoned_checkout_2/en/email.html', 'workflows/wf_abandoned_checkout.workflow.json'])
    assert.equal(st.of(f), 'current', f);
  s.cleanup();
});
