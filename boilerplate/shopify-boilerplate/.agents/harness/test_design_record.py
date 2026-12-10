"""Design-to-code regressions: merged record, legacy reader, signature diff, preview stamp and concept pick.

Synthetic fixtures only; they never certify a real client theme, concept or human approval.
"""
import contextlib
import copy
import io
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from tests.readiness_fixture import seed_readiness
from tests.quality_fixture import seed_quality
from tests.design_fixture import seed_design_signature, approve_design, ensure_baseline, PATHS

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('design_record_cli', HERE/'cli.py')
h = importlib.util.module_from_spec(spec); spec.loader.exec_module(h)
dr = h.design_record_module()


class DesignRecordTests(unittest.TestCase):
    platform = 'shopify'

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.root = Path(self.tmp.name)
        h.initialize(self.root, 'pilot', self.platform)
        seed_readiness(self.root)
        h.atomic_json(self.root/'context/requirements.json', [{'id': 'R1', 'source': 'synthetic', 'acceptance_criteria': ['Content task']}])
        contract = h.read_json(HERE/'templates/client-design.example.json'); contract['client_id'] = 'pilot'
        contract['components'][0]['source'] = 'context/design/brief.md'
        for c in contract['components']: c['source'] = 'context/design/brief.md'  # template placeholders -> an existing file
        for name in ['brief.md', 'tokens.json', 'page-map.json', 'component-map.json', 'state-matrix.md']:
            (self.root/'context/design'/name).write_text('{}')
        h.atomic_json(self.root/'context/design/client-design.json', contract)
        seed_quality(self.root, h)
        self.paths = PATHS[self.platform]
        ensure_baseline(self.root, h)

    def tearDown(self): self.tmp.cleanup()

    def write_baseline_equal_to_tree(self):
        manifest = dr.baseline_manifest(self.root, self.platform)
        dr.write_baseline(self.root, manifest)

    def test_concept_pick_stamps_before_the_design_record_exists(self):
        # The concept is signed before ecom-design writes design-record.json, so stamp must not need it.
        preview = self.root/self.paths['preview']
        preview.parent.mkdir(parents=True, exist_ok=True); preview.write_text('one')
        concept = {'schema_version': 1, 'client_id': 'pilot', 'selection': {'direction_id': 'a', 'rationale': 'Synthetic pick'},
                   'directions': [{'id': 'a', 'preview': {'files': [{'path': self.paths['preview'], 'sha256': '0' * 64}], 'compositions': []}}]}
        h.atomic_json(self.root/dr.CONCEPT, concept)
        dry = dr.stamp(self.root, dry_run=True)
        self.assertEqual(dry['outcome'], 'dry_run'); self.assertIsNone(dry['record'])
        self.assertEqual(dry['concept_approval_subject'], dr.concept_subject(concept))  # on-disk subject; nothing written
        result = dr.stamp(self.root)
        self.assertEqual(result['outcome'], 'concept_only'); self.assertFalse(dr.merged(self.root))
        stamped = h.read_json(self.root/dr.CONCEPT)
        self.assertEqual(stamped['directions'][0]['preview']['files'][0]['sha256'], h.digest(b'one'))
        self.assertEqual(result['concept_approval_subject'], dr.concept_subject(stamped))
        self.assertIn('approvals.json concept', result['concept_approval_gate'])

    def test_legacy_records_are_read_until_migrated_then_merged_record_wins(self):
        h.validate_design_contract(self.root); h.validate_build_readiness(self.root); h.validate_quality(self.root, 'design', approved=True)
        self.assertEqual(dr.outputs(self.root), ['design/client-design.json', 'design/quality-plan.json', 'design/build-readiness.json'])
        legacy_plan = dr.section_hash(self.root, 'quality_plan')
        self.assertEqual(legacy_plan, h.digest((self.root/'context/design/quality-plan.json').read_bytes()))
        dr.migrate(self.root)
        self.assertEqual(dr.outputs(self.root), ['design/design-record.json'])
        for name in ['client-design.json', 'quality-plan.json', 'build-readiness.json']:
            self.assertFalse((self.root/'context/design'/name).exists()); self.assertTrue((self.root/'context/design/migrated'/name).is_file())
        record = dr.load_record(self.root)
        self.assertEqual(set(record), {'schema_version', 'client_id', 'design', 'quality_plan', 'readiness'})
        self.assertEqual(h.schema_errors(record, 'design-record'), [])
        # Readers see the same legacy-shaped sections.
        h.validate_design_contract(self.root); h.validate_build_readiness(self.root)
        self.assertEqual(h.design_section(self.root, 'readiness')['client_id'], 'pilot')
        # A stray legacy file is ignored once the merged record exists.
        h.atomic_json(self.root/'context/design/build-readiness.json', {'broken': True}); h.validate_build_readiness(self.root)
        # The approval subject is now the canonical section value: old approval no longer covers it.
        with self.assertRaisesRegex(h.HarnessError, 'approval does not cover'): h.validate_quality(self.root, 'design', approved=True)

    def test_merged_schema_sections_track_legacy_schemas(self):
        merged = json.loads((HERE/'schemas/design-record.schema.json').read_text())
        for section, legacy in dr.LEGACY_SCHEMAS.items():
            source = json.loads((HERE/'schemas'/(legacy + '.schema.json')).read_text())
            for key in ['$schema', 'title']: source.pop(key, None)
            for key in ['schema_version', 'client_id']: source['properties'].pop(key)
            source['required'] = [r for r in source['required'] if r not in {'schema_version', 'client_id'}]
            self.assertEqual(merged['properties'][section], source, section + ' drifted; regenerate design-record.schema.json')

    def test_stamp_design_computes_hashes_signature_and_approval_template(self):
        record = h.read_json(self.root/'context/design/build-readiness.json'); record['inputs']['guidelines']['sha256'] = '0' * 64
        h.atomic_json(self.root/'context/design/build-readiness.json', record)
        with self.assertRaisesRegex(ValueError, 'missing'): dr.stamp(self.root)
        result = dr.stamp(self.root, migrate_legacy=True)
        # Stale readiness sources are reported, never silently re-hashed.
        self.assertNotIn('/readiness/inputs/guidelines', result['refreshed'])
        self.assertTrue(any('readiness sources changed' in note and '/readiness/inputs/guidelines' in note for note in result['notes']))
        self.assertEqual(dr.load_record(self.root)['readiness']['inputs']['guidelines']['sha256'], '0' * 64)
        result = dr.stamp(self.root, refresh_readiness=True)
        self.assertIn('/readiness/inputs/guidelines', result['refreshed'])
        h.validate_build_readiness(self.root)
        self.assertTrue(any('identical' in note for note in result['notes']))
        stamped = dr.load_record(self.root)
        self.assertEqual(h.schema_errors(stamped, 'design-record'), [])
        self.assertEqual(stamped['preview']['route'], dr.LAYERS[self.platform]['route'])
        self.assertEqual('approvals.json design', result['approval_template']['gate'])
        self.assertNotIn('status', result['approval_template'])
        self.assertIn(dr.value_hash(stamped['signature']), result['approval_template']['subject_hashes'])
        self.assertIn('STOP', result['approval_template']['note'])
        self.assertEqual(result['approval_template']['preview'], {'route': stamped['preview']['route'], 'files': stamped['preview']['files']})
        # Restamping without changes keeps the approval subjects stable.
        again = dr.stamp(self.root)
        self.assertEqual(again['approval_template']['subject_hashes'], result['approval_template']['subject_hashes'])
        self.assertEqual(again['refreshed'], [])

    def test_full_design_gate_passes_with_signature_preview_and_concept(self):
        seed_design_signature(self.root, h)
        h.validate_stage_outputs(self.root, 'design')
        self.assertEqual(h.validate_design_signature(self.root)['mode'], 'merged')
        self.assertEqual(h.main(['--root', str(self.root), 'validate-concept']), 0)
        self.assertEqual(h.main(['--root', str(self.root), 'stamp-design', '--dry-run']), 0)

    def test_theme_identical_to_boilerplate_cannot_be_approved(self):
        seed_design_signature(self.root, h)
        self.write_baseline_equal_to_tree(); approve_design(self.root, h)
        with self.assertRaisesRegex(h.HarnessError, 'identical to the boilerplate'): h.validate_stage_outputs(self.root, 'design')

    def test_preview_only_changes_do_not_count_as_a_signature_layer(self):
        seed_design_signature(self.root, h)
        self.write_baseline_equal_to_tree()
        extra = self.root/self.paths['preview']; extra.write_text('preview edited after baseline')
        approve_design(self.root, h)
        with self.assertRaisesRegex(h.HarnessError, 'identical to the boilerplate'): h.validate_design_signature(self.root)

    def test_planned_signature_source_is_rejected_at_approval(self):
        seed_design_signature(self.root, h)
        record = dr.load_record(self.root)
        record['design']['components'].append({**record['design']['components'][-1], 'id': 'planned-card', 'source': 'apps/storefront/app/signature/planned-card.tsx'})
        h.atomic_json(self.root/dr.RECORD, record); approve_design(self.root, h)
        with self.assertRaisesRegex(h.HarnessError, 'planned sources are not allowed'): h.validate_design_signature(self.root)
        record['design']['components'] = [c for c in record['design']['components'] if not (c.get('signature') or c.get('region') == 'signature')]
        h.atomic_json(self.root/dr.RECORD, record); approve_design(self.root, h)
        with self.assertRaisesRegex(h.HarnessError, 'region "signature"'): h.validate_design_signature(self.root)

    def test_theme_change_after_stamp_needs_restamp_and_reapproval_but_later_stages_continue(self):
        seed_design_signature(self.root, h)
        (self.root/self.paths['signature']).write_text('signature evolved during implementation')
        with self.assertRaisesRegex(h.HarnessError, 'changed since stamp-design'): h.validate_design_signature(self.root)
        h.validate_design_signature(self.root, approval_time=False)
        h.validate_stage_outputs(self.root, 'design', approval=False)
        (self.root/self.paths['preview']).write_text('preview evolved')
        dr.stamp(self.root)
        with self.assertRaisesRegex(h.HarnessError, 'approval does not cover'): h.validate_stage_outputs(self.root, 'design')
        approve_design(self.root, h); h.validate_stage_outputs(self.root, 'design')

    def test_signature_layer_restamp_alone_needs_reapproval(self):
        seed_design_signature(self.root, h)
        h.validate_stage_outputs(self.root, 'design')
        (self.root/self.paths['signature']).write_text('signature changed after the owner approved')
        dr.stamp(self.root)  # design and preview sections unchanged; only the signature diff moved
        with self.assertRaisesRegex(h.HarnessError, 'approval does not cover'): h.validate_stage_outputs(self.root, 'design')
        approve_design(self.root, h); h.validate_stage_outputs(self.root, 'design')

    def test_approvals_sync_records_and_links_the_owner_gates(self):
        seed_design_signature(self.root, h)
        # The owner's true gates are recorded and the concept record is linked into concept.json by sync alone.
        (self.root/'context/evidence/concept-approval.json').unlink(); (self.root/dr.APPROVAL).unlink()
        concept = h.read_json(self.root/dr.CONCEPT); concept['selection'].pop('approval'); h.atomic_json(self.root/dr.CONCEPT, concept)
        rows = {r['gate']: r for r in h.approvals(self.root, sync=True)['gates']}
        self.assertEqual((rows['concept']['state'], rows['design']['state']), ('approved', 'approved'))
        self.assertEqual(h.read_json(self.root/dr.CONCEPT)['selection']['approval']['path'], 'context/evidence/concept-approval.json')
        dr.validate_concept(self.root, h.schema_errors, h.quality_module().approval); h.validate_stage_outputs(self.root, 'design')
        # The signature layer changes after approval: sync withdraws the design gate, the concept stays approved.
        (self.root/self.paths['signature']).write_text('signature changed after the owner approved'); dr.stamp(self.root)
        rows = {r['gate']: r for r in h.approvals(self.root, sync=True)['gates']}
        self.assertEqual((rows['concept']['state'], rows['design']['state']), ('approved', 'reset to false'))
        self.assertIs(h.read_json(self.root/'approvals.json')['design'], False)
        with self.assertRaisesRegex(h.HarnessError, 'human design approval required|quality artifact missing'): h.validate_stage_outputs(self.root, 'design')
        # Withdrawing the concept (true -> false) removes its record and link.
        approvals = h.read_json(self.root/'approvals.json'); approvals['concept'] = False; h.atomic_json(self.root/'approvals.json', approvals)
        h.approvals(self.root, sync=True)
        self.assertFalse((self.root/'context/evidence/concept-approval.json').exists())
        self.assertNotIn('approval', h.read_json(self.root/dr.CONCEPT)['selection'])
        # The SEO waiver is not offered before an audit exists.
        self.assertIn('no SEO audit yet', next(r for r in h.approvals(self.root)['gates'] if r['gate'] == 'seo_waiver')['note'])

    def test_approval_must_reference_stamped_preview_files(self):
        seed_design_signature(self.root, h)
        approval = h.read_json(self.root/dr.APPROVAL); approval['preview']['files'] = []
        h.atomic_json(self.root/dr.APPROVAL, approval)
        with self.assertRaisesRegex(h.HarnessError, 'preview route/pattern files'): h.validate_design_signature(self.root)

    def test_legacy_records_cannot_obtain_new_approval_but_remain_readable_later(self):
        with self.assertRaisesRegex(h.HarnessError, 'stamp-design --migrate'): h.validate_stage_outputs(self.root, 'design')
        h.validate_stage_outputs(self.root, 'design', approval=False)

    def test_concept_requires_three_distinct_previewed_directions_and_human_pick(self):
        seed_design_signature(self.root, h)
        original = h.read_json(self.root/dr.CONCEPT)
        cases = []
        near = copy.deepcopy(original); near['directions'][1]['signature'] = {**near['directions'][0]['signature'], 'motif': 'Different motif', 'hero_scene': 'Different scene', 'display_face': 'Different face'}
        cases.append((near, 'differ on only 3'))
        two = copy.deepcopy(original); two['directions'] = two['directions'][:2]; cases.append((two, 'too few items|exactly three'))
        missing = copy.deepcopy(original); missing['directions'][0]['preview']['files'] = [{'path': self.paths['direction'].format(id='missing'), 'sha256': '0' * 64}]
        cases.append((missing, 'concept preview file missing'))
        outside = copy.deepcopy(original); outside['directions'][0]['preview']['home'] = '/'; cases.append((outside, 'design-preview route/pattern variant'))
        unpicked = copy.deepcopy(original); unpicked.pop('selection'); cases.append((unpicked, 'selection required'))
        shared = copy.deepcopy(unpicked); shared['directions'][1]['preview']['files'] = shared['directions'][0]['preview']['files']; cases.append((shared, 'share'))
        token_only = copy.deepcopy(unpicked); token_only['directions'][2]['preview']['compositions'] = token_only['directions'][1]['preview']['compositions']; cases.append((token_only, 'share'))
        no_card = copy.deepcopy(unpicked); no_card['directions'][0]['preview']['compositions'][1]['role'] = 'hero'; cases.append((no_card, 'hero and card composition'))
        not_preview = copy.deepcopy(unpicked); not_preview['directions'][0]['preview']['files'] = [{'path': self.paths['signature'], 'sha256': h.digest((self.root/self.paths['signature']).read_bytes())}]
        cases.append((not_preview, 'not a design-preview'))
        stale = copy.deepcopy(unpicked); stale['directions'][2]['preview']['compositions'][0]['sha256'] = '1' * 64; cases.append((stale, 'does not match the file on disk'))
        early = copy.deepcopy(unpicked); early['directions'][1]['archived'] = True; cases.append((early, 'only a losing direction can be archived'))
        for value, message in cases:
            with self.subTest(message=message):
                h.atomic_json(self.root/dr.CONCEPT, value)
                with self.assertRaisesRegex(ValueError, message): dr.validate_concept(self.root, h.schema_errors, h.quality_module().approval)
        h.atomic_json(self.root/dr.CONCEPT, original)
        # After the pick is approved the losers may be archived (flag + hashes kept) or deleted.
        archived = copy.deepcopy(original); losers = [d for d in archived['directions'] if d['id'] != archived['selection']['direction_id']]
        losers[0]['archived'] = True
        for loser in losers:
            for ref in loser['preview']['files'] + loser['preview']['compositions']: (self.root/ref['path']).unlink()
        h.atomic_json(self.root/dr.CONCEPT, archived)
        self.assertEqual(dr.validate_concept(self.root, h.schema_errors, h.quality_module().approval)['selection']['direction_id'], 'a')
        # The selected direction still has to exist.
        hero = self.root/archived['directions'][0]['preview']['compositions'][0]['path']; body = hero.read_bytes(); hero.unlink()
        with self.assertRaisesRegex(ValueError, 'hero composition missing'): dr.validate_concept(self.root, h.schema_errors, h.quality_module().approval)
        hero.write_bytes(body)
        path = self.root/'context/evidence/concept-approval.json'; record = h.read_json(path); record['actor_kind'] = 'agent'
        h.atomic_json(path, record); original['selection']['approval']['sha256'] = h.digest(path.read_bytes()); h.atomic_json(self.root/dr.CONCEPT, original)
        with self.assertRaisesRegex(ValueError, 'human approval'): dr.validate_concept(self.root, h.schema_errors, h.quality_module().approval)

    def test_design_direction_must_name_the_approved_concept(self):
        seed_design_signature(self.root, h, selected='b')
        record = dr.load_record(self.root); record['design']['direction']['concept_id'] = 'c'
        h.atomic_json(self.root/dr.RECORD, record); approve_design(self.root, h)
        with self.assertRaisesRegex(h.HarnessError, 'concept_id'): h.validate_design_signature(self.root)


    def test_templates_are_schema_valid_and_concept_axes_differ(self):
        record = h.read_json(HERE/'templates/design-record.example.json')
        self.assertEqual(h.schema_errors(record, 'design-record'), [])
        concept = h.read_json(HERE/'templates/concept.example.json')
        self.assertEqual(h.schema_errors(concept, 'concept'), [])
        directions = concept['directions']
        for i, left in enumerate(directions):
            for right in directions[i + 1:]:
                self.assertGreaterEqual(len(dr.axis_differences(left['signature'], right['signature'])), dr.MIN_AXIS_DIFFERENCES)
        self.assertEqual(record['design']['direction']['concept_id'], concept['selection']['direction_id'])

    def test_theme_baseline_is_pinned_in_version_json(self):
        seed_design_signature(self.root, h)
        self.write_baseline_equal_to_tree()
        version = h.read_json(self.root/dr.VERSION)
        self.assertEqual(version['theme_baseline_sha256'], h.digest((self.root/dr.BASELINE).read_bytes()))
        tampered = h.read_json(self.root/dr.BASELINE); tampered['files'] = {}
        dr.write(self.root/dr.BASELINE, tampered)  # an edit without re-pinning
        with self.assertRaisesRegex(h.HarnessError, 'theme_baseline_sha256 pinned'): h.validate_design_signature(self.root, approval_time=False)
        with self.assertRaisesRegex(ValueError, 'theme_baseline_sha256 pinned'): dr.stamp(self.root, dry_run=True)
        # theme-baseline --write regenerates the manifest and re-pins it.
        with contextlib.redirect_stdout(io.StringIO()): self.assertEqual(h.main(['--root', str(self.root), 'theme-baseline', '--write']), 0)
        self.assertEqual(h.read_json(self.root/dr.VERSION)['theme_baseline_sha256'], h.digest((self.root/dr.BASELINE).read_bytes()))
        dr.theme_diff(self.root, self.platform)

    def test_boilerplate_theme_baseline_is_well_formed(self):
        manifest = h.read_json(HERE/'baseline/theme-baseline.json')
        self.assertEqual(h.read_json(HERE/'version.json')['theme_baseline_sha256'], h.digest((HERE/'baseline/theme-baseline.json').read_bytes()))
        self.assertEqual(manifest['schema_version'], 1)
        self.assertIn(manifest['platform'], dr.LAYERS)
        previews = [path for path in manifest['files'] if dr.is_preview(path, manifest['platform'])]
        self.assertTrue(previews, 'the boilerplate ships a design-preview route/patterns')

class WordPressDesignRecordTests(DesignRecordTests):
    platform = 'wordpress'

    def test_planned_signature_source_is_rejected_at_approval(self):
        seed_design_signature(self.root, h)
        record = dr.load_record(self.root)
        record['design']['components'].append({**record['design']['components'][-1], 'id': 'planned-card', 'source': 'wordpress/themes/client-theme/parts/planned.html'})
        h.atomic_json(self.root/dr.RECORD, record); approve_design(self.root, h)
        with self.assertRaisesRegex(h.HarnessError, 'planned sources are not allowed'): h.validate_design_signature(self.root)

    def test_concept_requires_three_distinct_previewed_directions_and_human_pick(self):
        seed_design_signature(self.root, h)
        original = h.read_json(self.root/dr.CONCEPT)
        missing = copy.deepcopy(original); missing['directions'][0]['preview']['files'] = [{'path': 'wordpress/themes/client-theme/patterns/design-preview-missing.php', 'sha256': '0' * 64}]
        h.atomic_json(self.root/dr.CONCEPT, missing)
        with self.assertRaisesRegex(ValueError, 'concept preview file missing'): dr.validate_concept(self.root, h.schema_errors, h.quality_module().approval)


if __name__ == '__main__': unittest.main()
