import importlib.util
import json
import tempfile
import unittest
from tests.readiness_fixture import seed_readiness
from tests.quality_fixture import seed_quality
from unittest.mock import patch
from pathlib import Path

spec = importlib.util.spec_from_file_location('harness_cli', Path(__file__).resolve().parents[1] / 'cli.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)

class HarnessTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root/'package.json').write_text('{"name":"shopify-test"}')
        h.initialize(self.root, 'acme', 'shopify')
        h.inventory_module().scan(self.root)
    def tearDown(self): self.tmp.cleanup()
    def write(self, name, value):
        if name=='context/requirements.json':
            for item in value: item.setdefault('source','fixture PRD')
        if name=='context/tasks.json':
            for item in value: item.setdefault('depends_on',[]);item.setdefault('status','pending')
        if name.startswith('context/evidence/') and isinstance(value,dict):
            value.setdefault('project_id',h.read_json(self.root/'context/project.json')['project_id']);value.setdefault('schema_version',2);value.setdefault('client_id','acme');value.setdefault('environment_id','acme-local');value.setdefault('task_ids',['T1','T2']);value.setdefault('requirement_ids',['R1'])
        if name=='context/design/editability.json':
            for field in value.get('fields',[]): field.setdefault('surfaces',['web'])
        p=self.root/name; p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(json.dumps(value)); return p
    def test_record_evidence_dispatch_preserves_test_command(self):
        from contextlib import redirect_stdout, redirect_stderr
        from io import StringIO
        artifact=self.root/'context/evidence/dispatch.log'
        artifact.write_text('test command exited successfully')
        output='context/evidence/dispatch.json'
        args=['--root',str(self.root),'record-evidence','--stage','test',
              '--artifact','context/evidence/dispatch.log','--check','cli-dispatch',
              '--out',output,'--test-mode','regression','--command','bun test',
              '--exit-code','0']
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            self.assertEqual(h.main(args),0)
        record=h.read_json(self.root/output)
        self.assertEqual(record['test_result']['command'],'bun test')
        self.assertEqual(record['test_result']['mode'],'regression')
        h.validate_evidence(self.root, output, 'test')
        explore='context/evidence/dispatch-explore.json'
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            self.assertEqual(h.main(['--root',str(self.root),'record-evidence',
                '--stage','explore','--artifact','context/evidence/dispatch.log',
                '--check','cli-dispatch','--out',explore]),0)
        h.validate_evidence(self.root, explore, 'explore')
        missing='context/evidence/missing-expected-red.json'
        args[args.index('regression')]='expected_red'
        args[args.index(output)]=missing
        with redirect_stdout(StringIO()), redirect_stderr(StringIO()):
            self.assertEqual(h.main(args),1)
        self.assertFalse((self.root/missing).exists())

    def test_init_preserves_answers(self):
        p=self.root/'context/questions.md'; p.write_text('Answer: blue')
        h.initialize(self.root,'acme','shopify')
        self.assertEqual(p.read_text(),'Answer: blue')
        with self.assertRaises(h.HarnessError): h.initialize(self.root,'other','shopify')
    def test_fingerprint_untracked_and_secrets(self):
        first=h.fingerprint(self.root)
        (self.root/'.env').write_text('secret')
        self.assertEqual(first,h.fingerprint(self.root))
        (self.root/'apps').mkdir()
        (self.root/'apps/new.ts').write_text('export const x = 1;')
        self.assertNotEqual(first,h.fingerprint(self.root))
    def test_lock_prevents_parallel_coordinators(self):
        with h.state_lock(self.root):
            with self.assertRaises(h.HarnessError):
                with h.state_lock(self.root): pass
    def test_stage_cannot_pass_without_evidence(self):
        with self.assertRaises(h.HarnessError): h.checkpoint(self.root,'explore','passed',None)
    def test_stage_pass_rejects_stale_evidence(self):
        self.write('context/evidence/test.json',{'outcome':'passed','stage':'explore','source_fingerprint':'old','checks':[{'name':'inspection','outcome':'passed'}]})
        with self.assertRaises(h.HarnessError): h.checkpoint(self.root,'explore','passed','context/evidence/test.json')
    def test_prerequisites(self):
        p=self.write('context/evidence/test.json',{'outcome':'passed','stage':'design','source_fingerprint':h.fingerprint(self.root),'checks':[{'name':'inspection','outcome':'passed'}]})
        with self.assertRaises(h.HarnessError): h.checkpoint(self.root,'design','passed',str(p.relative_to(self.root)))
    def test_workers_runtime_cap(self):
        self.write('context/tasks.json',[{'id':'task1','owned_paths':['apps/one']},{'id':'task2','owned_paths':['apps/two']}])
        h.acquire_worker(self.root,'one','task1',2,'medium')
        with self.assertRaises(h.HarnessError): h.acquire_worker(self.root,'two','task2',2,'medium')
        h.release_worker(self.root,'one')
        self.assertEqual(h.read_state(self.root)['workers'],{})
    def test_path_escape(self):
        with self.assertRaises(h.HarnessError): h.inside(self.root,'../bad')
    def test_duplicate_sku_and_invalid_money(self):
        p={'id':'shoe','title':'Shoe','type':'physical','currency':'USD','variants':[{'id':'a','sku':'ONE','price':'5.00'},{'id':'b','sku':'ONE','price':5.1}],'media':[]}
        self.write('context/data/products/shoe/metadata.json',p)
        errors=h.validate_products(self.root)
        self.assertTrue(any('duplicate SKU' in x for x in errors))
        self.assertTrue(any('decimal string' in x for x in errors))
    def test_prototype_catalog_can_plan_but_cannot_release(self):
        readiness = seed_readiness(self.root)
        readiness['target'] = 'prototype'
        self.write('context/design/build-readiness.json', readiness)
        self.write('context/data/products/shoe/metadata.json', {
            'schema_version': 1, 'id': 'shoe', 'title': 'Shoe', 'type': 'physical',
            'currency': 'INR', 'options': [], 'variants': [
                {'id': 'shoe-default', 'sku': 'shoe', 'options': {}, 'price': '0',
                 'inventory': {'tracked': True, 'quantity': 5}}], 'media': []})
        self.write('context/catalog/import-plan.json', {'execution': 'not_run'})
        report = {'outcome': 'prototype', 'scope': 'product', 'prototype_only': True,
                  'harness_product_schema_outcome': 'passed',
                  'blocking_reasons': ['Zero price is temporary']}
        self.write('context/catalog/validation.json', report)
        h.atomic_json(self.root/'context/catalog/coverage.json',h.quality_module().catalog_inventory(self.root))
        h.validate_stage_outputs(self.root, 'catalog')
        with self.assertRaisesRegex(h.HarnessError, 'public verification'):
            h.validate_catalog_gate(self.root, launch=True)
        readiness['target'] = 'production'
        self.write('context/design/build-readiness.json', readiness)
        with self.assertRaisesRegex(h.HarnessError, 'prototype build readiness'):
            h.validate_stage_outputs(self.root, 'catalog')
        readiness['target'] = 'prototype'
        self.write('context/design/build-readiness.json', readiness)
        report.pop('blocking_reasons')
        self.write('context/catalog/validation.json', report)
        with self.assertRaisesRegex(h.HarnessError, 'explicit product prototype'):
            h.validate_stage_outputs(self.root, 'catalog')

    def test_duplicate_json_keys(self):
        p=self.root/'context/data/products/shoe/metadata.json';p.parent.mkdir(parents=True);p.write_text('{"id":"a","id":"b"}')
        self.assertTrue(any('duplicate JSON key' in x for x in h.validate_products(self.root)))
    def test_editability_requires_three_layers(self):
        self.write('app.tsx',{})
        self.write('context/requirements.json',[{'id':'R1','description':'Brand colors editable','acceptance_criteria':['Edit in admin'],'status':'selected'}])
        self.write('context/design/editability.json',{'fields':[{'id':'brand','requirement_id':'R1','kind':'design','source_of_truth':'Shopify metaobject','admin_surface':'Brand settings','read_paths':['app.tsx']}],'exceptions':[]})
        report=h.audit_editability(self.root)
        self.assertEqual(report['layers']['contract']['outcome'],'passed')
        self.assertEqual(report['layers']['admin_roundtrip']['outcome'],'blocked')
        self.assertEqual(report['layers']['visual_regression']['outcome'],'blocked')
    def test_checkpoint_journal_recovery(self):
        h.checkpoint(self.root,'explore','in_progress',None)
        state=h.read_state(self.root)
        self.assertEqual(state['revision'],1)
        self.assertEqual(state['stages']['explore']['status'],'in_progress')
        (self.root/'context/state/run.json').write_text('{}')
        self.assertEqual(h.read_state(self.root)['revision'],1)

    def test_passed_stage_records_artifact_and_rejects_mutation(self):
        log=self.root/'context/evidence/check.log';log.write_text('inspected source')
        record={'outcome':'passed','stage':'explore','recorded_at':h.now(),'environment':'isolated test','source_fingerprint':h.fingerprint(self.root),'input_fingerprint':h.input_fingerprint(self.root),'checks':[{'name':'inspection','outcome':'passed','artifact':'context/evidence/check.log','sha256':h.digest(log.read_bytes())}]}
        self.write('context/evidence/check.json',record)
        state=h.checkpoint(self.root,'explore','passed','context/evidence/check.json')
        self.assertEqual(state['stages']['explore']['status'],'passed')
        log.write_text('changed result')
        with self.assertRaises(h.HarnessError): h.validate_evidence(self.root,'context/evidence/check.json','explore')
    def test_changed_prd_invalidates_completed_stage(self):
        state=h.read_state(self.root);state['stages']['intake']['status']='passed'
        with h.state_lock(self.root): h.save_state(self.root,state,'fixture',{})
        (self.root/'context/intake/PRD.md').write_text('Native mobile app now required')
        state=h.resume(self.root)
        self.assertEqual(state['stages']['intake']['status'],'stale')
    def test_interrupted_journal_tail_is_recovered(self):
        journal=self.root/'context/state/events.jsonl'
        with journal.open('a') as stream: stream.write('{"partial":')
        h.checkpoint(self.root,'explore','in_progress')
        self.assertEqual(h.read_state(self.root)['revision'],1)
        for line in journal.read_text().splitlines(): json.loads(line)

    def evidence(self, stage, name='check'):
        log=self.root/f'context/evidence/{name}.log';log.write_text('verified in isolated fixture')
        rel=f'context/evidence/{name}.json'
        self.write(rel,{'outcome':'passed','stage':stage,'recorded_at':h.now(),'environment':'isolated test','source_fingerprint':h.fingerprint(self.root),'input_fingerprint':h.input_fingerprint(self.root),'checks':[{'name':'check','outcome':'passed','artifact':str(log.relative_to(self.root)),'sha256':h.digest(log.read_bytes())}]})
        if stage in {'verify','release'}:
            record=h.read_json(self.root/rel);record['checks'] += [{**record['checks'][0],'id':check,'name':check} for check in ['client-design-match','responsive-states']];self.write(rel,record)
        return rel
    def ready_until(self,stage):
        seed_readiness(self.root)
        self.write('context/acceptance.json',{'fixture':True})
        self.write('context/review.json',{'reviewer_id':'independent-fixture','independent':True,'findings':[]})
        contract=h.read_json(Path(h.__file__).parent/'templates/client-design.example.json');contract['client_id']='acme'
        for component in contract['components']:component['source']='context/design/brief.md'
        self.write('context/design/client-design.json',contract)
        for file in ['brief.md','tokens.json','page-map.json','component-map.json','state-matrix.md']:
         path=self.root/'context/design'/file
         if not path.exists():path.write_text('{}')
        seed_quality(self.root,h)
        state=h.read_state(self.root)
        state['source_fingerprint']=h.fingerprint(self.root)
        state['input_domains']=h.input_domains(self.root)
        state['input_fingerprint']=h.input_fingerprint(self.root)
        for prior in h.STAGES[:h.STAGES.index(stage)]: state['stages'][prior]['status']='passed'
        with h.state_lock(self.root): h.save_state(self.root,state,'fixture',{})
    def test_admin_model_allows_planned_consumer(self):
        self.write('context/requirements.json',[{'id':'R1','acceptance_criteria':['editable brand']}])
        self.write('context/design/editability.json',{'fields':[{'id':'brand','requirement_id':'R1','kind':'design','source_of_truth':'metaobject','admin_surface':'Brand admin','read_paths':['apps/future.tsx']}],'exceptions':[]})
        self.ready_until('admin-model')
        self.assertEqual(h.validate_editability_plan(self.root),[])
        state=h.checkpoint(self.root,'admin-model','passed',self.evidence('admin-model'))
        self.assertEqual(state['stages']['admin-model']['status'],'passed')
    def test_checkpoint_detects_input_change_without_resume(self):
        self.ready_until('scope')
        (self.root/'context/intake/PRD.md').write_text('New scope')
        with self.assertRaises(h.HarnessError): h.checkpoint(self.root,'scope','passed',self.evidence('scope'))
        self.assertEqual(h.read_state(self.root)['stages']['intake']['status'],'stale')
    def test_failed_sibling_task_cannot_hide_behind_passed_task(self):
        self.write('context/requirements.json',[{'id':'R1','acceptance_criteria':['complete service']}])
        self.write('context/tasks.json',[{'id':'T1','requirement_ids':['R1'],'status':'passed','evidence':[self.evidence('implement','task')]},{'id':'T2','requirement_ids':['R1'],'status':'failed'}])
        self.evidence('implement','task')
        self.ready_until('verify')
        with patch.object(h,'audit_editability',return_value={'outcome':'passed'}):
            with self.assertRaisesRegex(h.HarnessError,'T2'): h.checkpoint(self.root,'verify','passed',self.evidence('verify'))
    def test_passed_task_requires_its_own_evidence(self):
        self.write('context/requirements.json',[{'id':'R1','acceptance_criteria':['complete service']}])
        self.write('context/tasks.json',[{'id':'T1','requirement_ids':['R1'],'status':'passed'}])
        self.ready_until('verify')
        with patch.object(h,'audit_editability',return_value={'outcome':'passed'}):
            with self.assertRaisesRegex(h.HarnessError,'task evidence missing'): h.checkpoint(self.root,'verify','passed',self.evidence('verify'))
    def test_product_options_schema_and_media_shape(self):
        product={'id':'shirt','title':'Shirt','type':'physical','currency':'USD','options':[{'name':'Size','values':['M']}],'variants':[{'id':'a','sku':'A','price':'10.00','options':{'Size':'XL'}}],'media':{}}
        self.write('context/data/products/shirt/metadata.json',product)
        errors=h.validate_products(self.root)
        self.assertTrue(any('schema_version' in e for e in errors))
        self.assertTrue(any('variant options' in e for e in errors))
        self.assertTrue(any('media must' in e for e in errors))
    def test_media_symlink_is_rejected(self):
        product={'schema_version':1,'id':'shirt','title':'Shirt','type':'physical','currency':'USD','variants':[{'id':'a','sku':'A','price':'10.00'}],'media':[{'path':'photo.jpg','alt':'shirt'}]}
        p=self.write('context/data/products/shirt/metadata.json',product)
        (p.parent/'actual.jpg').write_text('photo')
        (p.parent/'photo.jpg').symlink_to(p.parent/'actual.jpg')
        self.assertTrue(any('media path' in e for e in h.validate_products(self.root)))

    def test_in_progress_checkpoint_cannot_absorb_prd_drift(self):
        self.ready_until('test')
        (self.root/'context/intake/PRD.md').write_text('Changed acceptance')
        h.checkpoint(self.root,'test','in_progress')
        self.assertEqual(h.read_state(self.root)['stages']['intake']['status'],'stale')
        with self.assertRaises(h.HarnessError): h.checkpoint(self.root,'test','passed',self.evidence('test'))
    def test_acceptance_edit_changes_fingerprint_but_status_does_not(self):
        req=[{'id':'R1','acceptance_criteria':['original'],'status':'selected'}]
        self.write('context/requirements.json',req)
        first=h.input_fingerprint(self.root)
        req[0]['status']='passed';self.write('context/requirements.json',req)
        self.assertEqual(first,h.input_fingerprint(self.root))
        req[0]['acceptance_criteria']=['different'];self.write('context/requirements.json',req)
        self.assertNotEqual(first,h.input_fingerprint(self.root))
    def test_contract_change_invalidates_consumers_not_intake(self):
        req=[{'id':'R1','acceptance_criteria':['original']}]
        self.write('context/requirements.json',req);self.ready_until('test')
        req[0]['acceptance_criteria']=['changed'];self.write('context/requirements.json',req)
        h.checkpoint(self.root,'test','in_progress')
        state=h.read_state(self.root)
        self.assertEqual(state['stages']['intake']['status'],'passed')
        self.assertEqual(state['stages']['scope']['status'],'stale')
    def test_source_change_invalidates_readiness_on_checkpoint(self):
        self.ready_until('release')
        (self.root/'apps').mkdir(exist_ok=True);(self.root/'apps/change.ts').write_text('export const changed = true')
        h.checkpoint(self.root,'implement','in_progress')
        state=h.read_state(self.root)
        self.assertEqual(state['stages']['intake']['status'],'passed')
        self.assertEqual(state['stages']['review']['status'],'stale')
        self.assertEqual(state['stages']['verify']['status'],'stale')

    def test_blocked_requirement_blocks_final_verification(self):
        self.write('context/requirements.json',[{'id':'R1','acceptance_criteria':['done'],'status':'blocked'}])
        self.write('context/tasks.json',[{'id':'T1','requirement_ids':['R1'],'status':'passed','evidence':['context/evidence/task.json']}])
        self.evidence('implement','task');self.ready_until('verify')
        with patch.object(h,'audit_editability',return_value={'outcome':'passed'}):
            with self.assertRaisesRegex(h.HarnessError,'selected requirement is blocked'): h.checkpoint(self.root,'verify','passed',self.evidence('verify'))

class SeoStageTests(unittest.TestCase):
    """Harness 3.1.0: the seo stage, the legacy-journal migration and the release gate."""
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        (self.root/'package.json').write_text('{"name":"shopify-test"}')
        h.initialize(self.root,'acme','shopify')
    def tearDown(self): self.tmp.cleanup()
    def drop_stages(self,names):
        journal=self.root/'context/state/events.jsonl';lines=[]
        for line in journal.read_text().splitlines():
            event=json.loads(line)
            for name in names: event['state']['stages'].pop(name,None)
            lines.append(json.dumps(event,sort_keys=True))
        journal.write_text('\n'.join(lines)+'\n')
        run=h.read_json(self.root/'context/state/run.json')
        for name in names: run['stages'].pop(name,None)
        (self.root/'context/state/run.json').write_text(json.dumps(run))
    def pass_until(self,stage):
        state=h.read_state(self.root)
        for name in h.STAGES[:h.STAGES.index(stage)]: state['stages'][name]={'status':'passed','evidence':None}
        h.save_state(self.root,state,'fixture',{})
    def test_seo_sits_between_verify_and_release(self):
        self.assertEqual(h.STAGES[-3:],['verify','seo','release']);self.assertEqual(len(h.STAGES),15)
    def test_fourteen_stage_journal_loads_and_gains_pending_seo(self):
        self.drop_stages(['seo'])
        state=h.read_state(self.root)
        self.assertEqual(list(state['stages']),h.STAGES)
        self.assertEqual(state['stages']['seo'],{'status':'pending','evidence':None})
        h.checkpoint(self.root,'explore','in_progress')
        self.assertIn('seo',json.loads((self.root/'context/state/events.jsonl').read_text().splitlines()[-1])['state']['stages'])
    def test_fourteen_stage_run_json_without_journal_loads(self):
        self.drop_stages(['seo']);(self.root/'context/state/events.jsonl').unlink()
        self.assertEqual(h.read_state(self.root)['stages']['seo']['status'],'pending')
    def test_journal_missing_two_stages_still_raises(self):
        self.drop_stages(['seo','release'])
        with self.assertRaisesRegex(h.HarnessError,'invalid journal state'): h.read_state(self.root)
    def test_release_fails_while_seo_is_pending(self):
        self.pass_until('seo')
        with patch.object(h,'validate_evidence',return_value={}):
            with self.assertRaisesRegex(h.HarnessError,'earlier stages have not passed'): h.checkpoint(self.root,'release','passed','context/evidence/release.json')
    def test_seo_pass_requires_validate_seo(self):
        self.pass_until('seo')
        with patch.object(h,'validate_evidence',return_value={}):
            with self.assertRaisesRegex(h.HarnessError,'SEO gate failed: no scorecard'): h.checkpoint(self.root,'seo','passed','context/evidence/seo.json')
    def test_invalid_seo_waiver_does_not_open_the_gate(self):
        waiver=self.root/h.SEO_WAIVER;waiver.parent.mkdir(parents=True);waiver.write_text(json.dumps({'status':'approved','actor_kind':'human','reviewer':'agent'}))
        with self.assertRaisesRegex(h.HarnessError,'SEO waiver is invalid'): h.require_seo_gate(self.root)
    def test_waiver_subject_tracks_source(self):
        before=h.seo_waiver_subject(self.root)
        self.assertRegex(before,'^[0-9a-f]{64}$')
        (self.root/'package.json').write_text('{"name":"shopify-test","version":"2"}')
        self.assertNotEqual(h.seo_waiver_subject(self.root),before)
    def test_validate_seo_command_exit_code(self):
        from contextlib import redirect_stdout
        from io import StringIO
        out=StringIO()
        with redirect_stdout(out): self.assertEqual(h.main(['--root',str(self.root),'validate-seo']),1)
        self.assertEqual(json.loads(out.getvalue())['outcome'],'failed')

if __name__ == '__main__': unittest.main()
