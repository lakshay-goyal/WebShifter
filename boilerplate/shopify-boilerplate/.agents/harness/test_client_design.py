"""Design contract regressions; synthetic fixtures never certify real client UI."""
import copy
import importlib.util
from pathlib import Path
import tempfile
import unittest
from tests.readiness_fixture import seed_readiness

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('design_cli',HERE/'cli.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

class DesignTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        h.initialize(self.root,'pilot','shopify')
        seed_readiness(self.root)
        h.atomic_json(self.root/'context/requirements.json',[{'id':'R1'}])
        self.contract=h.read_json(HERE/'templates/client-design.example.json')
        self.contract['client_id']='pilot'
        self.contract['components'][0]['source']='components/card.txt'
        source=self.root/'components/card.txt';source.parent.mkdir();source.write_text('synthetic component contract')
    def tearDown(self): self.tmp.cleanup()
    def save(self): h.atomic_json(self.root/'context/design/client-design.json',self.contract)
    def image(self,relative):
        path=self.root/relative;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(('synthetic image fixture: '+relative).encode())
        return {'path':relative,'sha256':h.digest(path.read_bytes()),'observations':'Actual composition, type, imagery, spacing and motion notes recorded after inspection','intended_use':'Inform an original layout parameter choice without copying artwork','rights_status':'reference_only','provenance':'Synthetic fixture provenance; replace with actual source and permission facts'}
    def save_references(self,images):
        h.atomic_json(self.root/'context/design/reference-observations.json',{'schema_version':1,'images':images})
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
        original=copy.deepcopy(self.contract)
        for decision in self.contract['direction']['decisions']:decision['dimension']='color'
        self.save()
        with self.assertRaisesRegex(h.HarnessError,'non-color'):h.validate_design_contract(self.root)
        self.contract=original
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
    def test_reference_manifest_full_coverage_and_missing_entries(self):
        first=self.image('context/assets/moodboard/hero.PNG');second=self.image('context/assets/moodboard/nested/grid.webp')
        (self.root/'context/assets/moodboard/notes.txt').write_text('not an inspected image')
        self.save_references([first,second]);self.save();h.validate_design_contract(self.root)
        self.save_references([first])
        with self.assertRaisesRegex(h.HarnessError,'coverage mismatch.*grid.webp'):h.validate_reference_observations(self.root)
        (self.root/'context/design/reference-observations.json').unlink()
        with self.assertRaisesRegex(h.HarnessError,'manifest required'):h.validate_design_contract(self.root)
    def test_reference_manifest_hash_mismatch_rejected(self):
        item=self.image('context/assets/moodboard/hero.png');item['sha256']='0'*64;self.save_references([item])
        with self.assertRaisesRegex(h.HarnessError,'hash mismatch'):h.validate_reference_observations(self.root)
    def test_reference_manifest_stale_entries_rejected(self):
        item=self.image('context/assets/moodboard/current.png');stale={**item,'path':'context/assets/moodboard/removed.png'}
        self.save_references([item,stale])
        with self.assertRaisesRegex(h.HarnessError,'extra/stale.*removed.png'):h.validate_reference_observations(self.root)
    def test_empty_moodboard_allows_absent_or_explicit_empty_manifest(self):
        self.assertEqual(h.validate_reference_observations(self.root)['images'],[])
        self.save();h.validate_design_contract(self.root)
        self.save_references([]);h.validate_design_contract(self.root)
    def test_reference_manifest_malformed_and_escaping_paths_rejected(self):
        item=self.image('context/assets/moodboard/current.png');item.pop('observations');self.save_references([item])
        with self.assertRaisesRegex(h.HarnessError,'missing observations'):h.validate_reference_observations(self.root)
        item=self.image('context/assets/moodboard/current.png');item['path']='context/assets/moodboard/../../outside.png';self.save_references([item])
        with self.assertRaisesRegex(h.HarnessError,'escapes moodboard'):h.validate_reference_observations(self.root)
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
