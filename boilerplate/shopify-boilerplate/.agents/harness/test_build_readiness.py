"""Preview/launch separation, source integrity and actual checkpoint regression tests."""
import copy
import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from tests.readiness_fixture import seed_readiness

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('readiness_cli',HERE/'cli.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)


class ReadinessTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        h.initialize(self.root,'pilot','shopify')
        self.record=seed_readiness(self.root)
    def tearDown(self):self.tmp.cleanup()
    def save(self):h.atomic_json(self.root/'context/design/build-readiness.json',self.record)
    def test_prototype_can_be_planned_but_cannot_be_launched(self):
        self.record['target']='prototype'
        self.record['assets']=[{'id':'hero','purpose':'Original product scene','kind':'product','status':'placeholder',
                                'rights':'unknown','generation':'forbidden','blocks_launch':True}]
        self.save()
        self.assertEqual(h.validate_build_readiness(self.root)['launch_blockers'],['asset hero'])
        with self.assertRaisesRegex(h.HarnessError,'prototype'):h.validate_build_readiness(self.root,launch=True)
        self.record['target']='production';self.save()
        with self.assertRaisesRegex(h.HarnessError,'asset hero'):h.validate_build_readiness(self.root,launch=True)
    def test_input_drift_missing_guidelines_and_cross_client_rejected(self):
        original=copy.deepcopy(self.record)
        for mutation,message in [('hash','hash mismatch'),('guidelines','guidelines'),('client','identity')]:
            self.record=copy.deepcopy(original)
            if mutation=='hash':self.record['inputs']['business'][0]['sha256']='0'*64
            if mutation=='guidelines':self.record['inputs']['guidelines']['path']='context/intake/other.md'
            if mutation=='client':self.record['client_id']='other'
            self.save()
            with self.assertRaisesRegex(h.HarnessError,message):h.validate_build_readiness(self.root)
    def test_asset_source_and_rights_cannot_be_faked_by_ready_status(self):
        path=self.root/'context/assets/brand/hero.svg';path.write_text('<svg/>')
        asset={'id':'hero','purpose':'Decorative art','kind':'decorative','status':'ready','rights':'approved',
               'generation':'permitted','blocks_launch':True,'approval':'Synthetic fixture approval only',
               'source':{'path':'context/assets/brand/hero.svg','sha256':h.digest(path.read_bytes())}}
        self.record['assets']=[asset];self.save();h.validate_build_readiness(self.root,launch=True)
        asset['rights']='reference_only';self.save()
        with self.assertRaisesRegex(h.HarnessError,'approved rights'):h.validate_build_readiness(self.root)
        asset['rights']='approved';asset['source']['path']='context/assets/moodboard/hero.svg';self.save()
        with self.assertRaisesRegex(h.HarnessError,'allowed input folder'):h.validate_build_readiness(self.root)
        asset['source']['path']='context/assets/brand/hero.svg';path.write_text('<svg>changed</svg>');self.save()
        with self.assertRaisesRegex(h.HarnessError,'hash mismatch'):h.validate_build_readiness(self.root)
    def test_business_blockers_and_platform_selection(self):
        self.record['capabilities'][1].update(status='missing',blocks_launch=True)
        self.record['assumptions']=[{'id':'pricing','statement':'Confirm deposit rules','status':'proposed','basis':'Q1','blocks_launch':True}]
        self.save()
        with self.assertRaisesRegex(h.HarnessError,'capability.*assumption'):h.validate_build_readiness(self.root,launch=True)
        self.record['implementation']='wordpress_native';self.save()
        with self.assertRaisesRegex(h.HarnessError,'platform'):h.validate_build_readiness(self.root)
        project=h.read_json(self.root/'context/project.json');project['platform']='wordpress';h.atomic_json(self.root/'context/project.json',project)
        for implementation in ['wordpress_native','wordpress_headless_typescript']:
            self.record['implementation']=implementation;self.save();h.validate_build_readiness(self.root)
    def test_missing_duplicate_and_omitted_records(self):
        original=copy.deepcopy(self.record)
        self.record['capabilities'].pop();self.save()
        with self.assertRaises(h.HarnessError):h.validate_build_readiness(self.root)
        self.record=original;self.record['capabilities'].append(self.record['capabilities'][0]);self.save()
        with self.assertRaisesRegex(h.HarnessError,'duplicate'):h.validate_build_readiness(self.root)
        (self.root/'context/design/build-readiness.json').unlink()
        with self.assertRaisesRegex(h.HarnessError,'required'):h.validate_build_readiness(self.root)
    def test_actual_checkpoint_refuses_preview_at_verify_and_release(self):
        # Exercise the existing complete slice protocol; intercept only the new readiness result.
        spec=importlib.util.spec_from_file_location('readiness_protocol',HERE/'tests/test_review_regressions.py')
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        for target in ['verify','release']:
            fixture=module.ReviewRegressions('test_complete_two_slice_protocol_and_release_integrity')
            fixture.setUp();original=module.h.validate_build_readiness
            def preview_at_target(root,launch=False):
                # Inspect the stage via the actual checkpoint call stack, not a mocked checkpoint.
                import inspect
                stage=next((frame.frame.f_locals.get('stage') for frame in inspect.stack() if frame.function=='checkpoint'),None)
                if launch and stage==target:
                    # The merged design record now carries readiness; legacy files are migrated.
                    dr=module.h.design_record_module();record=dr.load_record(root)
                    record['readiness']['target']='prototype';module.h.atomic_json(root/dr.RECORD,record)
                return original(root,launch=launch)
            try:
                with patch.object(module.h,'validate_build_readiness',side_effect=preview_at_target):
                    with self.assertRaisesRegex(module.h.HarnessError,'prototype'):
                        fixture.test_complete_two_slice_protocol_and_release_integrity()
            finally:fixture.tearDown()
