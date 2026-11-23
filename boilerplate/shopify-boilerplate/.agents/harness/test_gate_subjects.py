"""Independent adversarial regressions for v2 acceptance subjects and promotion."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from tests.quality_fixture import seed_quality

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('subject_cli',HERE/'cli.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

class GateSubjectTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);h.initialize(self.root,'pilot','shopify')
    def tearDown(self):self.tmp.cleanup()
    def put(self,path,value):
        p=self.root/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(value));return p
    def proof(self,stage='verify',checks=('activate','positive','negative')):
        artifact=self.root/'context/evidence/check.log';artifact.write_text('Synthetic protocol check; no external verification claimed')
        record=h.record_evidence(self.root,stage,'context/evidence/check.log',checks[0],['T1'],['R1'])
        record['checks']=[{**record['checks'][0],'id':name,'name':name} for name in checks]
        record['service_ids']=['S1'];record['surfaces']=['web']
        return record
    def service_fixture(self):
        self.put('context/requirements.json',[{'id':'R1','source':'fixture','acceptance_criteria':['provider works'],'surfaces':['web']}])
        self.put('context/tasks.json',[{'id':'T1','requirement_ids':['R1'],'depends_on':[],'status':'passed','owned_paths':['apps/service.ts'],'acceptance_checks':['activate','positive','negative'],'surfaces':['web']}])
        self.put('context/composition.json',{'services':[{'id':'S1','requirement_ids':['R1'],'acceptance_checks':['activate','positive','negative']}]})
        self.put('context/feature-matrix.json',{'requirements':[{'requirement_id':'R1','approach':'custom','acceptance':'provider works'}]})
        self.put('context/services/marketplace-decisions.json',{'decisions':[{'requirement_ids':['R1'],'rationale':'fixture custom','selected':'custom','checked_at':h.now()}]})
        self.put('context/review.json',{'reviewer_id':'independent-reviewer','independent':True,'findings':[]})
        self.put('context/acceptance.json',{'requirement_ids':['R1'],'surfaces':['web'],'services':[{'id':'S1','status':'verified','environment_id':'pilot-local','evidence':'context/evidence/service.json'}]})
        seed_quality(self.root,h)
        self.put('context/evidence/service.json',self.proof())
    def test_service_evidence_cannot_be_architecture_proof_or_substring_subject(self):
        self.service_fixture();h.validate_stage_outputs(self.root,'verify')
        for update in [{'stage':'explore'},{'service_ids':'S10'},{'service_ids':['S10']},{'requirement_ids':[]}]:
            with self.subTest(update=update):
                self.put('context/evidence/service.json',{**self.proof(),**update})
                with self.assertRaises(h.HarnessError):h.validate_stage_outputs(self.root,'verify')
    def test_service_requires_declared_target_and_negative_activation_checks(self):
        self.service_fixture()
        self.put('context/evidence/service.json',self.proof(checks=('activate','positive')))
        with self.assertRaisesRegex(h.HarnessError,'check'):h.validate_stage_outputs(self.root,'verify')
        self.put('context/evidence/service.json',self.proof())
        acceptance=h.read_json(self.root/'context/acceptance.json');acceptance['services'][0]['environment_id']='another-store'
        self.put('context/acceptance.json',acceptance)
        with self.assertRaisesRegex(h.HarnessError,'environment'):h.validate_stage_outputs(self.root,'verify')
    def test_acceptance_cannot_omit_native_or_selected_service(self):
        self.service_fixture()
        requirements=h.read_json(self.root/'context/requirements.json');requirements[0]['surfaces'].append('ios');self.put('context/requirements.json',requirements)
        with self.assertRaisesRegex(h.HarnessError,'surfaces'):h.validate_stage_outputs(self.root,'verify')
        acceptance=h.read_json(self.root/'context/acceptance.json');acceptance['surfaces'].append('ios');acceptance['services']=[];self.put('context/acceptance.json',acceptance)
        with self.assertRaisesRegex(h.HarnessError,'services'):h.validate_stage_outputs(self.root,'verify')
    def test_marketplace_cannot_omit_requirement_or_substitute_named_provider(self):
        self.put('context/requirements.json',[{'id':'R1','source':'fixture','acceptance_criteria':['native']},{'id':'R2','source':'fixture','acceptance_criteria':['booking'],'provider_id':'required-provider'}])
        decisions={'decisions':[{'requirement_ids':['R1'],'rationale':'native','selected':'native','checked_at':h.now()}]}
        self.put('context/services/marketplace-decisions.json',decisions)
        with self.assertRaisesRegex(h.HarnessError,'omit'):h.validate_stage_outputs(self.root,'marketplace')
        decisions['decisions'].append({'requirement_ids':['R2'],'rationale':'qualifies','selected':'plugin','provider_id':'different-provider','checked_at':h.now(),'official_sources':['https://example.invalid'],'mandatory_coverage':['booking'],'cost_model':{'currency':'USD'},'compatibility':['web']})
        self.put('context/services/marketplace-decisions.json',decisions)
        with self.assertRaisesRegex(h.HarnessError,'provider'):h.validate_stage_outputs(self.root,'marketplace')
    def test_plan_requires_scenario_ids_paths_and_surfaces(self):
        self.put('context/test-plan.md','Synthetic scenario plan')
        task={'id':'T1','requirement_ids':['R1'],'depends_on':[],'status':'pending','owned_paths':['apps/view.ts'],'acceptance_checks':['save'],'surfaces':['web']}
        for name in ['owned_paths','acceptance_checks','surfaces']:
            with self.subTest(name=name):
                self.put('context/tasks.json',[{key:value for key,value in task.items() if key!=name}])
                with self.assertRaisesRegex(h.HarnessError,name):h.validate_stage_outputs(self.root,'plan')
    def test_native_requirement_cannot_pass_with_only_web_task_proofs(self):
        spec=importlib.util.spec_from_file_location('native_protocol_fixture',HERE/'tests/test_review_regressions.py')
        fixture_module=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture_module)
        class NativeRequirement(fixture_module.ReviewRegressions):
            def put(self,path,value):
                if path=='context/requirements.json':
                    for requirement in value: requirement['surfaces']=['web','ios']
                if path=='context/acceptance.json': value['surfaces']=['web','ios']
                return super().put(path,value)
        fixture=NativeRequirement('test_complete_two_slice_protocol_and_release_integrity');fixture.setUp()
        try:
            with self.assertRaisesRegex(fixture_module.h.HarnessError,'surface'):
                fixture.test_complete_two_slice_protocol_and_release_integrity()
        finally: fixture.tearDown()

    def test_selected_unsupported_requirement_blocks_scope_and_final_acceptance(self):
        self.service_fixture()
        self.put('context/feature-matrix.json',{'requirements':[{'requirement_id':'R1','approach':'unsupported','acceptance':'provider works'}]})
        for stage in ['scope','verify']:
            with self.subTest(stage=stage):
                with self.assertRaisesRegex(h.HarnessError,'unsupported'):
                    h.validate_stage_outputs(self.root,stage)

    def test_required_service_cannot_be_excluded_after_original_scope_pass(self):
        self.service_fixture();h.validate_stage_outputs(self.root,'scope')
        composition=h.read_json(self.root/'context/composition.json')
        composition['services'][0].update(status='excluded',rationale='fixture attempted omission')
        self.put('context/composition.json',composition)
        acceptance=h.read_json(self.root/'context/acceptance.json');acceptance['services']=[];self.put('context/acceptance.json',acceptance)
        for stage in ['scope','verify']:
            with self.subTest(stage=stage):
                with self.assertRaisesRegex(h.HarnessError,'exclude'):
                    h.validate_stage_outputs(self.root,stage)

    def release_fixture(self):
        self.service_fixture()
        for kind in ['rollback','postdeploy']:
            record=self.proof(stage='release',checks=(kind,));record['deployment_id']='deployment-1'
            self.put('context/evidence/'+kind+'.json',record)
        self.put('context/release-manifest.json',{'status':'released','environment_id':'pilot-local','deployment_id':'deployment-1','operator':'fixture','rollback_evidence':'context/evidence/rollback.json','postdeploy_evidence':'context/evidence/postdeploy.json'})
        h.validate_stage_outputs(self.root,'release')

    def test_generic_release_log_cannot_prove_rollback_and_postdeployment(self):
        self.release_fixture()
        record=self.proof(stage='release',checks=('generic',));record['deployment_id']='deployment-1'
        self.put('context/evidence/rollback.json',record)
        with self.assertRaisesRegex(h.HarnessError,'check'):
            h.validate_stage_outputs(self.root,'release')

    def test_release_proof_must_name_exact_deployment(self):
        self.release_fixture()
        record=self.proof(stage='release',checks=('postdeploy',));record['deployment_id']='other-deployment'
        self.put('context/evidence/postdeploy.json',record)
        with self.assertRaisesRegex(h.HarnessError,'deployment'):
            h.validate_stage_outputs(self.root,'release')

    def test_local_history_survives_promotion_but_cannot_be_current_acceptance(self):
        path='context/evidence/local.json';self.put(path,self.proof())
        project=h.read_json(self.root/'context/project.json');project['environment_id']='pilot-staging';self.put('context/project.json',project)
        h.validate_evidence(self.root,path,fresh=False)
        with self.assertRaisesRegex(h.HarnessError,'environment'):h.validate_evidence(self.root,path)
    def test_explore_rejects_placeholder_and_accepts_fresh_inventory(self):
        self.put('context/knowledge/index.json',{'fixture':True})
        self.put('context/evidence/explore.json',self.proof(stage='explore'))
        with self.assertRaisesRegex(h.HarnessError,'inventory'):h.checkpoint(self.root,'explore','passed','context/evidence/explore.json')
        h.inventory_module().scan(self.root)
        h.checkpoint(self.root,'explore','passed','context/evidence/explore.json')

if __name__=='__main__':unittest.main()
