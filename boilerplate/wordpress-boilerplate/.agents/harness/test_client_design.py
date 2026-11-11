"""Design contract regressions; synthetic fixtures never certify real client UI."""
import copy
import importlib.util
from pathlib import Path
import tempfile
import unittest

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('design_cli',HERE/'cli.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

class DesignTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        h.initialize(self.root,'pilot','wordpress')
        h.atomic_json(self.root/'context/requirements.json',[{'id':'R1'}])
        self.contract=h.read_json(HERE/'templates/client-design.example.json')
        self.contract['client_id']='pilot'
        self.contract['components'][0]['source']='components/card.txt'
        source=self.root/'components/card.txt';source.parent.mkdir();source.write_text('synthetic component contract')
    def tearDown(self): self.tmp.cleanup()
    def save(self): h.atomic_json(self.root/'context/design/client-design.json',self.contract)
    def test_valid_contract_and_inclusive_unknown_gender(self):
        self.save();h.validate_design_contract(self.root)
        for relevance in ['relevant','not_relevant','unknown']:
            self.contract['audience']['gender']['relevance']=relevance
            self.save();h.validate_design_contract(self.root)
    def test_missing_or_cross_client_design_rejected(self):
        with self.assertRaises(h.HarnessError):h.validate_design_contract(self.root)
        self.contract['client_id']='other';self.save()
        with self.assertRaisesRegex(h.HarnessError,'identity'):h.validate_design_contract(self.root)
    def test_palette_swap_or_unknown_requirement_rejected(self):
        self.contract['direction']['decisions'][0]['dimension']='color';self.save()
        with self.assertRaisesRegex(h.HarnessError,'non-color'):h.validate_design_contract(self.root)
        self.contract['direction']['decisions'][0]['dimension']='composition'
        self.contract['direction']['decisions'][0]['requirement_ids']=['missing'];self.save()
        with self.assertRaisesRegex(h.HarnessError,'requirements'):h.validate_design_contract(self.root)
    def test_missing_gender_reason_states_parameters_or_pending_figma_rejected(self):
        original=copy.deepcopy(self.contract)
        for field in ['gender','states','parameters','figma']:
            with self.subTest(field=field):
                self.contract=copy.deepcopy(original)
                if field=='gender':self.contract['audience']['gender']['rationale']=' '
                if field=='states':self.contract['states']=['default']
                if field=='parameters':self.contract['components'][0]['parameters']={}
                if field=='figma':self.contract['figma']['status']='requested'
                self.save()
                with self.assertRaises(h.HarnessError):h.validate_design_contract(self.root)
    def test_source_escape_and_unimplemented_custom_component(self):
        self.contract['components'][0]['source']='../escape';self.save()
        with self.assertRaisesRegex(h.HarnessError,'escapes'):h.validate_design_contract(self.root)
        self.contract['components'][0].update(source='components/new.txt',approach='custom');self.save()
        h.validate_design_contract(self.root)
        with self.assertRaisesRegex(h.HarnessError,'source missing'):h.validate_design_contract(self.root,implemented=True)
    def test_manifest_parameters_must_exist_and_match_values(self):
        path=self.root/'components/component.json'
        h.atomic_json(path,{'props':[{'name':'variant','type':'string','values':['editorial','horizontal']}]})
        self.contract['components'][0]['source']='components/component.json'
        self.save();h.validate_design_contract(self.root)
        for parameters in [{'nonexistent':True},{'variant':'invented'},{'variant':True}]:
            self.contract['components'][0]['parameters']=parameters;self.save()
            with self.assertRaises(h.HarnessError):h.validate_design_contract(self.root)
    def test_design_change_invalidates_approval(self):
        self.save();state=h.read_state(self.root)
        state['input_domains']=h.input_domains(self.root)
        for stage in ['design','implement','verify']:state['stages'][stage]['status']='passed'
        self.contract['direction']['name']='Revised client direction';self.save()
        h.reconcile_checkpoint_inputs(self.root,state)
        for stage in ['design','implement','verify']:self.assertEqual(state['stages'][stage]['status'],'stale')
    def test_generic_evidence_cannot_pass_design_checkpoint(self):
        artifact=self.root/'context/evidence/fixture.txt';artifact.write_text('synthetic evidence')
        record=h.record_evidence(self.root,'design','context/evidence/fixture.txt','generic',[],['R1'])
        h.atomic_json(self.root/'context/evidence/design.json',record)
        with self.assertRaisesRegex(h.HarnessError,'required acceptance checks'):
            h.checkpoint(self.root,'design','passed','context/evidence/design.json')

if __name__=='__main__':unittest.main()
