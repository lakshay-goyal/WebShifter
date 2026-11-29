import importlib.util, json, tempfile, unittest
from pathlib import Path
from tests.readiness_fixture import seed_readiness
from tests.quality_fixture import seed_quality, refresh_quality_evidence
from tests.design_fixture import seed_design_signature
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('review_cli',Path(__file__).resolve().parents[1]/'cli.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
class ReviewRegressions(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);h.initialize(self.root,'acme','shopify')
 def tearDown(self):self.tmp.cleanup()
 def put(self,path,value):
  p=self.root/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(value));return p
 def test_init_repairs_partial_context(self):
  (self.root/'context/state/events.jsonl').unlink();(self.root/'context/state/run.json').unlink();(self.root/'context/tasks.json').unlink();h.initialize(self.root,'acme','shopify');self.assertEqual(h.validate(self.root),[])
 def test_contract_domains(self):
  for path in ['services/marketplace-decisions.json','client-profile.json','catalog/import-plan.json','feature-matrix.json','test-plan.md','decisions/provider.md']:
   before=h.input_fingerprint(self.root);self.put('context/'+path,{'provider':'different'});self.assertNotEqual(before,h.input_fingerprint(self.root),path)
 def test_nested_business_status_is_semantic(self):
  self.put('context/requirements.json',[{'id':'R1','status':'selected','business':{'status':'active'}}]);before=h.input_fingerprint(self.root);self.put('context/requirements.json',[{'id':'R1','status':'selected','business':{'status':'paused'}}]);self.assertNotEqual(before,h.input_fingerprint(self.root))
 def test_missing_product_metadata(self):
  p=self.root/'context/data/products/shoe/images';p.mkdir(parents=True);self.assertTrue(h.validate_products(self.root))
 def test_malformed_middle_journal_rejected(self):
  p=self.root/'context/state/events.jsonl';raw=p.read_text();p.write_text(raw+'{"not":"an event"}\n'+raw)
  with self.assertRaises(h.HarnessError):h.read_state(self.root)
 def test_schema_traceability(self):
  self.put('context/requirements.json',[{'id':'R1','acceptance_criteria':'yes'}]);self.put('context/tasks.json',[{'id':'T1','requirement_ids':['R1']}]);self.assertTrue(h.validate(self.root))
 def record(self,stage,name,task_ids=None):
  artifact='context/evidence/'+name+'.log';p=self.root/artifact;p.write_text('synthetic protocol fixture, no external claims')
  record=h.record_evidence(self.root,stage,artifact,name,task_ids,['R1']);record.update({'test_result':{'mode':'regression','command':'synthetic protocol fixture','exit_code':0}} if stage=='test' else {});record['checks'] += [{**record['checks'][0],'id':check,'name':check} for check in (['audience-fit','brand-differentiation','parameter-contracts','responsive-states'] if stage=='design' else ['client-design-match','responsive-states'] if stage in {'verify','release'} else [])];path='context/evidence/'+name+'.json';self.put(path,record);return path
 def test_evidence_subject_and_history_freshness(self):
  path=self.record('implement','first',['T1']);task={'id':'T1','requirement_ids':['R1']}
  h.validate_evidence(self.root,path,task=task)
  record=h.read_json(self.root/path);record['client_id']='other';self.put(path,record)
  with self.assertRaisesRegex(h.HarnessError,'client'):h.validate_evidence(self.root,path)
  record['client_id']='acme';self.put(path,record);(self.root/'apps').mkdir();(self.root/'apps/new.ts').write_text('export const x=1')
  h.validate_evidence(self.root,path,fresh=False,task=task)
  with self.assertRaisesRegex(h.HarnessError,'stale'):h.validate_evidence(self.root,path,task=task)
  with self.assertRaisesRegex(h.HarnessError,'task'):h.validate_evidence(self.root,path,fresh=False,task={'id':'T2','requirement_ids':['R1']})
 def test_two_slice_history_survives_later_source_and_resume(self):
  self.put('context/requirements.json',[{'id':'R1','source':'fixture','acceptance_criteria':['fixture']}])
  self.put('context/tasks.json',[{'id':t,'requirement_ids':['R1'],'depends_on':[],'status':'pending'} for t in ['T1','T2']])
  for task in ['T1','T2']:
   for phase in ['test','implement','review']:
    if phase=='implement':
     p=self.root/'apps'/task;p.parent.mkdir(exist_ok=True);p.write_text('new implementation')
    h.slice_checkpoint(self.root,task,phase,self.record(phase,task+phase,[task]))
  state=h.resume(self.root);self.assertEqual(len(state['slices']['T1']),3);self.assertEqual(len(state['slices']['T2']),3)
  historical=state['slices']['T1'][0];h.validate_evidence(self.root,historical['evidence'],fresh=False)
 def test_review_artifact_integrity_on_later_checkpoint(self):
  h.inventory_module().scan(self.root)
  path=self.record('explore','baseline');h.checkpoint(self.root,'explore','passed',path)
  (self.root/'context/evidence/baseline.log').unlink()
  with self.assertRaises(h.HarnessError):h.checkpoint(self.root,'intake','passed',self.record('intake','intake'))
 def test_json_forbidden_literal_and_exception_hash(self):
  self.put('context/requirements.json',[{'id':'R1','source':'fixture','acceptance_criteria':['editable']}]);self.put('packages/tokens/brand.json',{'brand':'Acme'})
  contract={'fields':[{'id':'brand','requirement_id':'R1','kind':'design','source_of_truth':'admin','admin_surface':'settings','read_paths':['packages/tokens/brand.json']}],'forbidden_literals':['Acme']}
  self.put('context/design/editability.json',contract);self.assertTrue(h.audit_editability(self.root)['layers']['contract']['findings'])
  path=self.root/'packages/tokens/brand.json';line=path.read_text();contract['exceptions']=[{'path':'packages/tokens/brand.json','line':1,'category':'engineering-invariant','reason':'fixture only','sha256':h.digest(line.encode())}];self.put('context/design/editability.json',contract)
  self.assertFalse(h.audit_editability(self.root)['layers']['contract']['findings']);self.put('packages/tokens/brand.json',{'brand':'Acme changed'});self.assertTrue(h.audit_editability(self.root)['layers']['contract']['findings'])
 def test_complete_two_slice_protocol_and_release_integrity(self):
  import hashlib
  req=[{'id':'R1','source':'context/intake/PRD.md#1','surfaces':['web'],'acceptance_criteria':['client admin edit renders']}]
  tasks=[{'id':tid,'requirement_ids':['R1'],'depends_on':[],'status':'pending','acceptance_checks':['acceptance'],'owned_paths':['apps/reader.ts'],'surfaces':['web']} for tid in ['T1','T2']]
  self.put('context/requirements.json',req);self.put('context/tasks.json',tasks)
  source=self.root/'context/intake/PRD.md';source.write_text('1. Client can edit brand and hero')
  self.put('context/intake-coverage.json',{'sources':[{'path':'context/intake/PRD.md','sha256':h.digest(source.read_bytes()),'sections':['1'],'status':'read'}]})
  seed_readiness(self.root,business='context/intake/PRD.md')
  for name in ['client-profile.json','catalog/import-plan.json','composition.json','bootstrap.json','design/tokens.json','design/page-map.json','knowledge/index.json']:self.put('context/'+name,{'fixture':True})
  self.put('context/composition.json',{'services':[]})
  self.put('context/catalog/validation.json',{'outcome':'passed','scope':'product'})
  self.put('context/feature-matrix.json',{'requirements':[{'requirement_id':'R1','approach':'custom','acceptance':'edit renders'}]})
  self.put('context/services/marketplace-decisions.json',{'decisions':[{'requirement_ids':['R1'],'rationale':'native content API','selected':'native','checked_at':h.now()}]})
  for name in ['design/brief.md','test-plan.md']:(self.root/'context'/name).write_text('Synthetic protocol fixture')
  reader=self.root/'apps/reader.ts';reader.parent.mkdir();reader.write_text('export const read = (value: string) => value;')
  field={'id':'brand','requirement_id':'R1','kind':'design','source_of_truth':'fixture admin','admin_surface':'fixture UI','read_paths':['apps/reader.ts'],'surfaces':['web'],'verification':{}}
  self.put('context/design/editability.json',{'fields':[field]})
  self.put('context/review.json',{'reviewer_id':'second-reviewer','independent':True,'findings':[]})
  self.put('context/acceptance.json',{'requirement_ids':['R1'],'surfaces':['web'],'services':[]})
  contract=h.read_json(Path(h.__file__).parent/'templates/client-design.example.json');contract['client_id']='acme'
  for component in contract['components']:component['source']='context/design/brief.md'
  self.put('context/design/client-design.json',contract)
  for file in ['brief.md','tokens.json','page-map.json','component-map.json','state-matrix.md']:
   path=self.root/'context/design'/file
   if not path.exists():path.write_text('{}')
  seed_quality(self.root,h)
  seed_design_signature(self.root,h)
  # verify/release always require the asset gate; this synthetic catalog has no imagery to generate.
  h.atomic_json(self.root/'context/media/asset-manifest.json',{'schema_version':1,'client_id':h.read_json(self.root/'context/project.json')['client_id'],'assets':[]})
  h.inventory_module().scan(self.root)
  for stage in h.STAGES[:h.STAGES.index('test')]:h.checkpoint(self.root,stage,'passed',self.record(stage,stage))
  for i,task in enumerate(tasks):
   for phase in ['test','implement','review']:
    if phase=='implement':(self.root/'apps'/('slice'+str(i)+'.ts')).write_text('export const value = 1;')
    proof=self.record(phase,task['id']+phase,[task['id']]);h.slice_checkpoint(self.root,task['id'],phase,proof)
    if phase in {'implement','review'}:task.setdefault('evidence',[]).append(proof)
   task['status']='passed'
  # Persist outcomes without changing contract; collect current integrated acceptance.
  self.put('context/tasks.json',tasks)
  for task in tasks:
   proof=self.record('verify','accept-'+task['id'],[task['id']]);record=h.read_json(self.root/proof);record['surfaces']=['web'];record['checks'][0]['id']='acceptance';self.put(proof,record);task['acceptance_evidence']=proof
  self.put('context/tasks.json',tasks)
  for layer,checks in [('admin_roundtrip',['save','reload','denied_role','invalid_input']),('visual_regression',['before','after','revert','cache','source_unchanged'])]:
   proof=self.record('verify',layer);record=h.read_json(self.root/proof);record.update(field_id='brand',verification_kind=layer,surfaces=['web']);record['checks']=[{**record['checks'][0],'id':name,'name':name} for name in checks];self.put(proof,record);field['verification'][layer]=proof
  self.put('context/design/editability.json',{'fields':[field]})
  refresh_quality_evidence(self.root,h)
  # Harness 3.1.0: release also needs the seo stage, gated by a passing context/seo scorecard (seo.py).
  self.put('context/seo/runs/20261129-000000-fixture/scorecard.json',{'outcome':{'images':{'modern_share':1.0},'hardcoded':{'findings':0,'prototype_catalog_active':False},'performance':{'pages_total':1,'pages_measured':1,'pages':[{'url':'/','after':{'performance':0.9,'seo':1.0}}]},'links':{'orphans':0,'max_click_depth':2},'urls':{'violations':0}}})
  for stage in ['test','implement','review','verify','seo']:h.checkpoint(self.root,stage,'passed',self.record(stage,'final-'+stage))
  rollback=self.record('release','rollback');postdeploy=self.record('release','postdeploy')
  for proof in [rollback,postdeploy]:
   record=h.read_json(self.root/proof);record['deployment_id']='synthetic-deployment';self.put(proof,record)
  self.put('context/release-manifest.json',{'status':'released','deployment_id':'synthetic-deployment','environment_id':'acme-local','rollback_evidence':rollback,'postdeploy_evidence':postdeploy,'operator':'fixture'})
  h.checkpoint(self.root,'release','passed',self.record('release','release'))
  (self.root/'context/evidence/final-review.log').unlink()
  with self.assertRaises(h.HarnessError):h.checkpoint(self.root,'release','passed',self.record('release','damaged-release'))

 def test_historical_environment_survives_promotion(self):
  path=self.record('implement','history',['T1']);project=h.read_json(self.root/'context/project.json');project['environment_id']='acme-staging';self.put('context/project.json',project)
  h.validate_evidence(self.root,path,fresh=False,task={'id':'T1','requirement_ids':['R1']})
  with self.assertRaisesRegex(h.HarnessError,'environment'):h.validate_evidence(self.root,path)

 def test_init_repairs_first_torn_journal_and_preserves_tail(self):
  (self.root/'context/state/run.json').unlink();(self.root/'context/state/events.jsonl').write_text('{"partial":')
  h.initialize(self.root,'acme','shopify');self.assertEqual(h.validate(self.root),[]);self.assertEqual(len(list((self.root/'context/state').glob('initialization-torn-*'))),1)
 def test_context_symlink_cannot_write_another_workspace(self):
  with tempfile.TemporaryDirectory() as outside:
   root=self.root/'aliased';root.mkdir();(root/'context').symlink_to(outside)
   with self.assertRaisesRegex(h.HarnessError,'symlink'):h.initialize(root,'other','shopify')
   self.assertEqual(list(Path(outside).iterdir()),[])

 def test_workers_require_tasks_and_disjoint_ownership(self):
  with self.assertRaisesRegex(h.HarnessError,'declared task'):h.acquire_worker(self.root,'one','unknown',4,'medium')
  self.put('context/tasks.json',[{'id':'T1','owned_paths':['apps/storefront'],'depends_on':[],'status':'pending'},{'id':'T2','owned_paths':['apps/storefront/header.tsx'],'depends_on':[],'status':'pending'}])
  h.acquire_worker(self.root,'one','T1',4,'medium')
  with self.assertRaisesRegex(h.HarnessError,'overlaps'):h.acquire_worker(self.root,'two','T2',4,'medium')

 def test_real_process_worker_cap_preserves_journal(self):
  import subprocess,sys,concurrent.futures
  self.put('context/tasks.json',[{'id':'T'+str(i),'owned_paths':['apps/task'+str(i)],'depends_on':[],'status':'pending'} for i in range(16)])
  cli=Path(h.__file__).resolve()
  def acquire(i):return subprocess.run([sys.executable,str(cli),'--root',str(self.root),'workers','acquire','--id','worker'+str(i),'--task','T'+str(i),'--slots','4'],capture_output=True).returncode
  with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool: results=list(pool.map(acquire,range(16)))
  self.assertEqual(results.count(0),3);state=h.read_state(self.root);self.assertEqual(len(state['workers']),3);self.assertEqual(state,h.read_json(self.root/'context/state/run.json'))

 def test_new_repository_same_slug_does_not_share_project_identity(self):
  path=self.record('implement','same-slug',['T1'])
  with tempfile.TemporaryDirectory() as other:
   root=Path(other);h.initialize(root,'acme','shopify');proof=h.read_json(self.root/path)
   target=root/path;target.write_text(json.dumps(proof));(root/'context/evidence/same-slug.log').write_text('synthetic protocol fixture, no external claims')
   with self.assertRaisesRegex(h.HarnessError,'project identity'):h.validate_evidence(root,path,fresh=False)

 def test_resume_surfaces_evidence_only_corruption(self):
  h.inventory_module().scan(self.root);proof=self.record('explore','baseline-resume');h.checkpoint(self.root,'explore','passed',proof)
  (self.root/'context/evidence/baseline-resume.log').unlink();state=h.resume(self.root);self.assertEqual(state['stages']['explore']['status'],'stale')
