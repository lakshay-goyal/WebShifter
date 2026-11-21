import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, rmSync, appendFileSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validatePackage } from '../lib/validate.mjs';
import { simulate, simulateAll } from '../lib/simulate.mjs';
import { checkSchema } from '../lib/schema.mjs';
import { read, write, safePath } from '../lib/files.mjs';
const workspace = fileURLToPath(new URL('../../', import.meta.url));
const example = resolve(workspace, 'examples/northstar-demo');
function fixture(t) {
  const root = mkdtempSync(resolve(tmpdir(),'zapo-test-'));
  t.after(() => rmSync(root,{recursive:true,force:true})); cpSync(example,root,{recursive:true}); return root;
}
function alter(root,file,fn) { const value=read(resolve(root,file)); fn(value); write(resolve(root,file),value); }
function codes(root) { return validatePackage(root).findings.map(f=>f.code); }
test('complete fictional package validates and all locales pass simulation', () => {
  const result=validatePackage(example); assert.deepEqual(result.findings,[]);
  const runs=simulateAll(result.data); assert.equal(runs.length,76); assert.ok(runs.every(r=>r.ok));
});
test('unbacked business facts cannot pass as confirmed',t=>{
  const root=fixture(t); alter(root,'business-profile.json',p=>p.facts[0].text='Guaranteed response in 5 minutes');
  assert.ok(codes(root).includes('EVIDENCE'));
});
test('unconfirmed knowledge cannot be consumed by an included intent',t=>{
  const root=fixture(t); alter(root,'knowledge-base.json',k=>k.articles[0].status='needs_confirmation');
  assert.ok(codes(root).includes('KNOWLEDGE'));
});
test('dangling edges and unreachable nodes are rejected',t=>{
  const root=fixture(t); alter(root,'workflows/chatbot.json',g=>{
    g.nodes.find(n=>n.id==='faq').next='missing'; g.nodes.push({id:'orphan',type:'end',message_id:'closed'});
  }); const found=codes(root); assert.ok(found.includes('EDGE')); assert.ok(found.includes('UNREACHABLE'));
});
test('automatic cycles with an escape branch are rejected',t=>{
  const root=fixture(t); alter(root,'workflows/chatbot.json',g=>g.nodes.find(n=>n.id==='lookup_order').outcomes.error='lookup_order');
  assert.ok(codes(root).includes('AUTO_CYCLE'));
});
test('dead-end user-driven loops are rejected',t=>{
  const root=fixture(t); alter(root,'workflows/chatbot.json',g=>{
    g.nodes.find(n=>n.id==='main').options=[{id:'loop',to:'main'}];
  }); assert.ok(codes(root).includes('DEAD_END'));
});
test('copy choice IDs and locale coverage must match graph',t=>{
  const root=fixture(t); alter(root,'messages/catalogue.json',m=>{
    m.messages=m.messages.filter(x=>!(x.id==='faq'&&x.locale==='hi'));
    m.messages[0].labels.fake='Fake';
  }); const found=codes(root); assert.ok(found.includes('COPY')); assert.ok(found.includes('CHOICE_MAPPING'));
});
test('reply-button limits and expanded variable bounds are enforced',t=>{
  const root=fixture(t); alter(root,'messages/catalogue.json',m=>{
    const item=m.messages.find(x=>x.id==='main');item.kind='buttons';delete item.list_button;
    const result=m.messages.find(x=>x.id==='order_result'); result.body='{{order_state}}'.repeat(60);
  }); const found=codes(root); assert.ok(found.includes('CHOICES')); assert.ok(found.includes('LENGTH'));
});
test('missing variables, sensitive output and unapproved template status fail',t=>{
  const root=fixture(t); alter(root,'messages/catalogue.json',m=>{m.messages[0].body='Hello {{secret}}';});
  assert.ok(codes(root).includes('VARIABLE'));
  alter(root,'templates/catalogue.json',m=>m.templates[0].provider_status='approved');
  assert.ok(codes(root).includes('SHAPE'));
});
test('history contract must retain queries, delivery history and bot pause control',t=>{
  const root=fixture(t); alter(root,'admin/contract.json',a=>{
    a.entities=a.entities.filter(e=>e.name!=='query');a.controls=a.controls.filter(c=>c!=='bot_pause_on_handoff');
    a.events=a.events.filter(e=>e!=='message.status');
  }); const found=codes(root);assert.ok(found.includes('HISTORY'));assert.ok(found.includes('CONTROL'));
});
test('retention duration needs confirmed evidence',t=>{
  const root=fixture(t);alter(root,'admin/contract.json',a=>a.retention.days=30);
  assert.ok(codes(root).includes('RETENTION'));
});
test('intent tests must assert their actual entry subtree',t=>{
  const root=fixture(t);alter(root,'tests/scenarios.json',s=>s.cases[0].expected_visited=[]);
  assert.ok(codes(root).includes('COVERAGE'));
});
test('a direct private lookup is denied even when a successful mock is supplied',()=>{
  const data=structuredClone(validatePackage(example).data);data.workflow.entry='lookup_order';
  const result=simulate(data,{id:'denied',events:[],mocks:{lookup_order:'success'},expected_node:'human',expected_status:'handed_off'});
  assert.ok(result.ok);assert.ok(result.transcript.some(e=>e.outcome==='unauthorized'));
  assert.ok(!result.visited.includes('order_result'));
});
test('missing integrations fail to a person instead of manufacturing status',()=>{
  const data=validatePackage(example).data;
  const result=simulate(data,data.scenarios.cases.find(c=>c.id==='no_integrations'));
  assert.ok(result.ok);assert.ok(result.transcript.some(e=>e.outcome==='unavailable'));
  assert.ok(!result.visited.includes('order_result'));
});
test('human ownership and expiry prevent further freeform bot replies',()=>{
  const data=validatePackage(example).data;
  for (const id of ['human_global','expired_window','stop_global']) {
    const run=simulate(data,data.scenarios.cases.find(c=>c.id===id)); assert.ok(run.ok);
    const firstCustomer=run.transcript.findIndex(e=>e.actor==='customer');
    const lastCustomer=run.transcript.findLastIndex(e=>e.actor==='customer');
    assert.ok(lastCustomer>firstCustomer);assert.ok(!run.transcript.slice(lastCustomer+1).some(e=>e.actor==='bot'));
  }
  const expired=simulate(data,data.scenarios.cases.find(c=>c.id==='expired_window'));
  assert.equal(expired.transcript.filter(e=>e.actor==='bot').length,1); // entry only
});
test('stale choices recover and invalid input retries terminate',()=>{
  const data=validatePackage(example).data;
  for (const id of ['stale_choice','retry_exhaustion']) assert.ok(simulate(data,data.scenarios.cases.find(c=>c.id===id)).ok);
});
test('transcripts redact captured customer input',()=>{
  const data=validatePackage(example).data;
  const run=simulate(data,data.scenarios.cases.find(c=>c.id==='verified_tracking'));
  assert.ok(!JSON.stringify(run.transcript).includes('DEMO-100'));
});
test('unsupported schema keywords and unknown artifact fields fail closed',()=>{
  assert.ok(checkSchema('x',{type:'string',format:'uri'}).length);
  assert.ok(checkSchema({secret:'x'},{type:'object',properties:{},additionalProperties:false}).length);
});
test('traversal and artifact symlinks are refused',t=>{
  const root=fixture(t);assert.throws(()=>safePath(root,'../outside'));
  rmSync(resolve(root,'knowledge-base.json'));symlinkSync('/etc/hosts',resolve(root,'knowledge-base.json'));
  assert.ok(codes(root).includes('JSON'));
});
test('CLI full draft run, both admin targets, current hashes and stale review/export refusal',t=>{
  const root=mkdtempSync(resolve(tmpdir(),'zapo-cli-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const path of ['kit','skills','docs','examples'])cpSync(resolve(workspace,path),resolve(root,path),{recursive:true});
  function cli(...args) {
    const run=spawnSync(process.execPath,[resolve(root,'kit/cli.mjs'),...args,'--json'],{encoding:'utf8',cwd:root});
    let output;try {output=JSON.parse(run.stdout);} catch {assert.fail(run.stderr||run.stdout);}
    return {code:run.status,output};
  }
  assert.equal(cli('setup').code,0);assert.equal(cli('setup','--check').code,0);
  assert.equal(cli('init','northstar-demo').code,0);assert.equal(cli('init','northstar-demo').code,1);
  const client=resolve(root,'outputs/northstar-demo');cpSync(example,client,{recursive:true});
  assert.equal(cli('manifest','record','--client','northstar-demo','--stage','plan').code,1);
  for(const stage of ['discovery','plan','workflow','copy','contract','scenarios']) {
    const result=cli('manifest','record','--client','northstar-demo','--stage',stage);assert.equal(result.code,0,JSON.stringify(result.output));
  }
  assert.equal(cli('simulate','--client','northstar-demo').code,0);
  // --by is used as a synthetic approval only in this isolated test workspace.
  assert.equal(cli('review','--client','northstar-demo','--by','Fixture reviewer').code,0);
  const shopify=cli('export','--client','northstar-demo','--target','shopify');assert.equal(shopify.code,0);
  assert.equal(read(resolve(shopify.output.path,'package.json')).go_live,false);
  assert.equal(read(resolve(shopify.output.path,'package.json')).review.scope,'design_only');
  assert.ok(existsSync(resolve(shopify.output.path,'ADMIN_CONTRACT.md')));
  assert.equal(cli('export','--client','northstar-demo','--target','wordpress').code,0);
  assert.equal(cli('export','--client','northstar-demo','--target','shopify').code,1);
  alter(client,'business-profile.json',p=>p.voice='Updated by client');
  const state=cli('manifest','plan','--client','northstar-demo');assert.equal(state.output.review,'stale');
  assert.ok(state.output.stages.every(s=>s.state==='stale'));
  assert.equal(cli('export','--client','northstar-demo','--target','custom').code,1);
  for(const stage of ['discovery','plan','workflow','copy','contract','scenarios'])assert.equal(cli('manifest','record','--client','northstar-demo','--stage',stage).code,0);
  appendFileSync(resolve(client,'brief.md'),'\nA newly supplied company detail.\n');
  assert.ok(cli('manifest','plan','--client','northstar-demo').output.stages.every(s=>s.state==='stale'));
  assert.equal(cli('init','../escape').code,1);
});
