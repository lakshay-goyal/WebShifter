"""Counterexamples for input loss, generic page maps, unsupported props and stale visual acceptance."""
import copy
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from tests.quality_fixture import seed_quality, refresh_quality_evidence

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('quality_test_cli',HERE/'cli.py');h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

class QualityTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);h.initialize(self.root,'pilot','shopify')
        self.q=h.quality_module();self.plan=seed_quality(self.root,h)
    def tearDown(self):self.tmp.cleanup()
    def put(self,path,value):h.atomic_json(self.root/path,value);return {'path':path,'sha256':h.digest((self.root/path).read_bytes())}
    def ref(self,path):return {'path':path,'sha256':h.digest((self.root/path).read_bytes())}
    def save_plan(self):self.put(self.q.PLAN,self.plan)
    def implemented(self):return h.validate_quality(self.root,'implementation')
    def sign(self,path,record,signer):h.atomic_json(self.root/path,self.q.sign_record(record,self.q.runner_key(self.root),signer))
    def mutate_dom(self,change):
        # Simulates the signed runner capturing a defective page; the defect itself must still fail.
        record=self.q.read(self.root/self.q.OBSERVATIONS);entry=record['entries'][0];path=entry['dom']['path'];d=self.q.read(self.root/path);change(d);entry['dom']=self.put(path,d);self.sign(self.q.OBSERVATIONS,record,'capture')
    def product(self,id='item',attributes=None):
        path='context/data/products/'+id+'/metadata.json';folder=self.root/Path(path).parent;folder.mkdir(parents=True,exist_ok=True)
        (folder/'detail.png').write_bytes(b'Synthetic product media, never published')
        d={'schema_version':1,'id':id,'description':'Supplied product description','attributes':attributes or {'dimensions':{'height':'42 cm (Estimated)'},'care':'Wipe with a dry cloth'},'media':[{'path':'detail.png','role':'feature-detail','alt':'Visible construction detail'}]}
        self.put(path,d);coverage=self.q.catalog_inventory(self.root);projection=self.put('context/evidence/product-projection.json',d);source=h.fingerprint(self.root)
        rendered=self.put('context/evidence/product-rendered.json',{'source_fingerprint':source,'text':' '.join(str(v) for _,v in self.q.facts(d)),'media_source_hashes':[h.digest((folder/'detail.png').read_bytes())]})
        for p in coverage['products']:
            actual=self.q.read(self.root/p['source']['path'])
            prefix='' if p['id']=='item' else p['id']+'-'
            projection=self.put('context/evidence/'+prefix+'product-projection.json',actual)
            rendered=self.put('context/evidence/'+prefix+'product-rendered.json',{'source_fingerprint':source,'text':' '.join(str(v) for _,v in self.q.facts(actual)),'media_source_hashes':[m['sha256'] for m in p['media']]})
            for item in p['fields']:
                item.update({'status':'mapped','destination':'Private product review','verification':'unverified','visibility':'private','projection':{**projection,'pointer':item['pointer']},'rendered':rendered,'source_fingerprint':source})
            for item in p['media']:
                media_projection=self.put('context/evidence/media-projection.json',{'sha256':item['sha256']})
                item.update({'status':'review_only','destination':'Private role-labeled gallery','verification':'estimated','visibility':'private','projection':{**media_projection,'pointer':'/sha256'},'rendered':rendered,'source_fingerprint':source})
        self.put(self.q.COVERAGE,coverage);return coverage,d
    def test_complete_synthetic_plan_and_review(self):
        self.assertEqual(h.validate_quality(self.root,'design',approved=True)['outcome'],'passed')
        self.assertEqual(self.implemented()['outcome'],'passed')
        result=h.validate_quality(self.root,'review')
        # brand/art_direction/distinctiveness come from the signed judge record, not review.json.
        self.assertEqual(result['judge'],{'art_direction':3.0,'brand':3.5,'distinctiveness':3.5,'references':3})
        self.assertEqual(result['score'],84.091)
    def test_four_industries_preserve_category_specific_unknown_attributes(self):
        fixtures={'seating':{'capacity':'120 kg (Estimated)','height':'44 cm'},'apparel':{'size_chart':{'M':'96 cm'},'fabric':'Cotton'},'skincare':{'ingredients':['Water','Glycerin'],'volume':'50 ml'},'parts':{'thread':'M8','compatibility':['Series A','Series B']}}
        for industry,attributes in fixtures.items():
            with self.subTest(industry=industry):
                coverage,d=self.product(industry,attributes);self.assertTrue(any('/attributes/' in x['pointer'] for p in coverage['products'] for x in p['fields']))
                self.assertEqual(self.q.validate_coverage(self.root,True)['pending'],0)
    def test_dropped_metadata_field_is_rejected(self):
        coverage,_=self.product();coverage['products'][0]['fields'].pop();self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'fields coverage'):self.q.validate_coverage(self.root,True)
    def test_new_source_attribute_requires_refreshed_disposition(self):
        coverage,d=self.product();d['attributes']['new_client_fact']='Custom fact';self.put('context/data/products/item/metadata.json',d)
        with self.assertRaisesRegex(ValueError,'source changed'):self.q.validate_coverage(self.root,True)
        refreshed=self.q.refresh_inventory(self.root)
        self.assertEqual(next(x for x in refreshed['products'][0]['fields'] if x['pointer']=='/attributes/new_client_fact')['status'],'pending')
        self.assertEqual(next(x for x in refreshed['products'][0]['fields'] if x['pointer']=='/description')['status'],'mapped')
    def test_runtime_projection_drops_or_changes_source_value(self):
        coverage,d=self.product();d.pop('description');projection=self.put('context/evidence/product-projection.json',d)
        for x in coverage['products'][0]['fields']:x['projection'].update(projection)
        self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'missing projection'):self.q.validate_coverage(self.root,True)
    def test_rendered_description_cannot_be_replaced_by_generic_notice(self):
        coverage,_=self.product();rendered=self.put('context/evidence/product-rendered.json',{'source_fingerprint':h.fingerprint(self.root),'text':'Details pending','media_source_hashes':[]})
        for x in coverage['products'][0]['fields']:x['rendered']=rendered
        self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'missing from rendered'):self.q.validate_coverage(self.root,True)
    def test_media_role_loss_and_missing_rendered_gallery_fail(self):
        coverage,_=self.product();coverage['products'][0]['media']=[];self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'media coverage'):self.q.validate_coverage(self.root,True)
    def test_media_role_reordering_is_not_inferred_from_filename(self):
        coverage,_=self.product();coverage['products'][0]['media'][0]['role']='primary';self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'role changed'):self.q.validate_coverage(self.root)
    def test_estimated_or_unverified_public_data_fails(self):
        coverage,_=self.product();coverage['products'][0]['fields'][0]['visibility']='public';self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'cannot be published'):self.q.validate_coverage(self.root)
    def test_exclusion_requires_specific_reason_and_owner(self):
        coverage,_=self.product();coverage['products'][0]['fields'][0].update(status='excluded',reason='')
        self.put(self.q.COVERAGE,coverage)
        with self.assertRaisesRegex(ValueError,'reason and owner'):self.q.validate_coverage(self.root)
    def test_pending_catalog_can_plan_but_not_complete_design(self):
        self.product();self.put(self.q.COVERAGE,self.q.catalog_inventory(self.root))
        self.assertEqual(h.validate_quality(self.root,'catalog')['outcome'],'passed')
        with self.assertRaisesRegex(h.HarnessError,'resolve every'):h.validate_quality(self.root,'design')
    def test_invented_tsx_prop_fails_explicit_parameter_contract(self):
        self.plan['components'][0]['parameters']['inventedUnsupportedSlot']=True;self.save_plan()
        with self.assertRaisesRegex(h.HarnessError,'unsupported parameter'):h.validate_quality(self.root,'design')
    def test_parameter_type_and_enum_rejected(self):
        self.plan['components'][0]['parameters']['title']=3;self.save_plan()
        with self.assertRaisesRegex(h.HarnessError,'parameter type'):h.validate_quality(self.root,'design')
    def test_summary_only_article_and_generic_page_anatomy_fail(self):
        self.plan['pages'][0]['kind']='article';self.plan['pages'][0]['states']=['default','long_content','focus'];self.plan['pages'][0]['sections'].append({'id':'body','role':'sections','component_id':'content','purpose':'Answer task','content_requirements':['Detailed source-backed answers']});self.plan['pages'][0]['content_mode']='summary';self.save_plan()
        with self.assertRaisesRegex(h.HarnessError,'full body'):h.validate_quality(self.root,'design')
    def test_selected_route_cannot_disappear_from_quality_plan(self):
        self.plan['pages']=[];self.save_plan()
        with self.assertRaisesRegex(h.HarnessError,'exact selected'):h.validate_quality(self.root,'design')
    def test_missing_industry_font_or_palette_preflight_fails(self):
        for key in ['industry','font_rationale','color_rationale']:
            original=copy.deepcopy(self.plan);self.plan['preflight'].pop(key);self.save_plan()
            with self.assertRaisesRegex(h.HarnessError,'preflight'):h.validate_quality(self.root,'design')
            self.plan=original
    def test_page_map_and_source_changes_invalidate_observations(self):
        self.plan['pages'][0]['goal']='Changed goal';self.save_plan()
        with self.assertRaisesRegex(h.HarnessError,'plan hash is stale'):self.implemented()
    def test_control_misalignment_fails_even_with_passed_interaction_string(self):
        self.mutate_dom(lambda d:d['control_groups'].update(actions=[50,62]))
        with self.assertRaisesRegex(h.HarnessError,'misaligned'):self.implemented()
    def test_overflow_and_low_contrast_fail(self):
        self.mutate_dom(lambda d:d.update(document_width=500))
        with self.assertRaisesRegex(h.HarnessError,'overflow'):self.implemented()
        refresh_quality_evidence(self.root,h);self.mutate_dom(lambda d:d['color_pairs'][0].update(foreground='#cccccc'))
        with self.assertRaisesRegex(h.HarnessError,'contrast'):self.implemented()
    def test_required_rendered_heading_fails(self):
        self.mutate_dom(lambda d:d.update(headings=[]))
        with self.assertRaisesRegex(h.HarnessError,'rendered content missing'):self.implemented()
    def test_missing_state_viewport_or_duplicate_browser_entry_fails(self):
        record=self.q.read(self.root/self.q.OBSERVATIONS);record['entries'].pop();self.sign(self.q.OBSERVATIONS,record,'capture')
        with self.assertRaisesRegex(h.HarnessError,'coverage mismatch'):self.implemented()
    def test_current_source_binding_is_required(self):
        (self.root/'apps/new.ts').write_text('export const x=1')
        with self.assertRaisesRegex(h.HarnessError,'source/input fingerprint is stale'):self.implemented()
    def test_human_approval_does_not_follow_changed_plan_or_cross_client(self):
        path='context/evidence/quality/design-approval.json';record=self.q.read(self.root/path);record['client_id']='another-client';self.put(path,record)
        with self.assertRaisesRegex(h.HarnessError,'client identity'):h.validate_quality(self.root,'design',approved=True)
    def test_self_approval_and_missing_concrete_previews_fail(self):
        path='context/evidence/quality/design-approval.json';record=self.q.read(self.root/path);record['actor_kind']='agent';self.put(path,record)
        with self.assertRaisesRegex(h.HarnessError,'human approval'):h.validate_quality(self.root,'design',approved=True)
        self.plan['previews']=[];self.save_plan()
        with self.assertRaisesRegex(h.HarnessError,'concrete design previews'):h.validate_quality(self.root,'design')
    def test_low_category_scores_and_fabricated_average_cannot_pass(self):
        record=self.q.read(self.root/self.q.REVIEW);record['score']=100;record['scores'][0]['score']=1;self.put(self.q.REVIEW,record)
        with self.assertRaisesRegex(h.HarnessError,'below acceptance floor'):h.validate_quality(self.root,'review')
    def test_evidence_symlink_escape_is_rejected(self):
        path=self.root/'context/evidence/link.json';path.symlink_to(self.root/'context/design/page-map.json')
        with self.assertRaisesRegex(ValueError,'symlink'):self.q.artifact(self.root,{'path':'context/evidence/link.json','sha256':'0'*64})
    def test_cli_inventory_refreshes_existing_ledger_and_preserves_old_ledger(self):
        # Re-running never fails on an existing ledger. A changed ledger archives the previous one;
        # an unchanged re-run adds no duplicate archive.
        history=self.root/'context/catalog/coverage-history'
        self.assertEqual(h.main(['--root',str(self.root),'inventory-content']),0)
        archived=len(list(history.glob('*.json'))) if history.exists() else 0
        self.assertEqual(h.main(['--root',str(self.root),'inventory-content','--refresh']),0)
        self.assertEqual(len(list(history.glob('*.json'))) if history.exists() else 0,archived)
        coverage=self.q.read(self.root/self.q.COVERAGE);coverage['scope_note']='Edited by hand';self.put(self.q.COVERAGE,coverage)
        self.assertEqual(h.main(['--root',str(self.root),'inventory-content']),0)
        self.assertEqual(len(list(history.glob('*.json'))),archived+1)
    def test_quality_contract_changes_invalidate_catalog_and_design(self):
        state=h.read_state(self.root);state['input_domains']=h.input_domains(self.root)
        for stage in ['catalog','design','review']:state['stages'][stage]['status']='passed'
        coverage=self.q.read(self.root/self.q.COVERAGE);coverage['scope_note']='Updated disposition policy';self.put(self.q.COVERAGE,coverage)
        h.reconcile_checkpoint_inputs(self.root,state)
        for stage in ['catalog','design','review']:self.assertEqual(state['stages'][stage]['status'],'stale')

class PlanHashParityTests(unittest.TestCase):
    """The JS runners must sign the same plan hash quality.plan_hash() checks (no browser needed)."""
    def test_runner_plan_hash_matches_python_section_hash(self):
        script=HERE.parents[1]/'packages/verify/lib/plan-hash.test.mjs'
        if shutil.which('node') is None or not script.is_file():self.skipTest('node or packages/verify unavailable')
        proc=subprocess.run(['node','--test',str(script)],capture_output=True,text=True,timeout=120)
        self.assertEqual(proc.returncode,0,proc.stdout[-2000:]+proc.stderr[-2000:])


if __name__=='__main__':unittest.main()
