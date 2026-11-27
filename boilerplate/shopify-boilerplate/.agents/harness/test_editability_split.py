"""Editability split: merchant content keeps the admin contract, agency art direction does not.

Synthetic fixtures only; they never certify a real client's editability or design.
"""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from tests.readiness_fixture import seed_readiness

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('editability_split_cli', HERE / 'cli.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)

LAYER = {'wordpress': 'wordpress/themes/client-theme/signature', 'shopify': 'apps/storefront/app/signature'}
MOTIF_CSS = '.signature-wave { fill: #ff5a1f; background: url(https://cdn.example.test/grain.png); }\n'
MOTIF_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 10"><path d="M0 5 C 25 0, 75 10, 100 5" fill="#1d3b2a"/></svg>\n'


class EditabilitySplitTests(unittest.TestCase):
    platform = 'wordpress'

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        h.initialize(self.root, 'acme', self.platform)
        self.layer = LAYER[self.platform]
        self.put('context/requirements.json', [{'id': 'R1', 'source': 'fixture PRD', 'acceptance_criteria': ['hero copy editable']}])
        self.write('apps/reader.ts', 'export const read = (value: string) => value;\n')
        self.write(self.layer + '/motif.css', MOTIF_CSS)
        self.write(self.layer + '/wave.svg', MOTIF_SVG)
        self.contract = {
            'fields': [{'id': 'hero-copy', 'requirement_id': 'R1', 'kind': 'content', 'source_of_truth': 'fixture admin',
                        'admin_surface': 'fixture editor', 'read_paths': ['apps/reader.ts'], 'surfaces': ['web']}],
            'agency_owned': [{'id': 'wave-motif', 'owner': 'agency', 'category': 'motif', 'paths': [self.layer],
                              'rationale': 'Organic divider is the agency signature, not merchant content',
                              'merchant_field_ids': ['hero-copy']}],
            'exceptions': []}

    def tearDown(self): self.tmp.cleanup()

    def write(self, relative, text):
        path = self.root / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        return path

    def put(self, relative, value): self.write(relative, json.dumps(value))

    def save(self): self.put('context/design/editability.json', self.contract)

    def contract_layer(self):
        self.save()
        return h.audit_editability(self.root)['layers']['contract']

    def test_agency_owned_layer_needs_no_admin_editor_or_read_path(self):
        layer = self.contract_layer()
        self.assertEqual(layer['outcome'], 'passed', layer)
        self.assertEqual(h.validate_editability_plan(self.root), [])
        report = h.audit_editability(self.root)
        self.assertEqual(report['agency_owned']['paths'], [self.layer])
        # Admin-roundtrip and propagation evidence stay required for merchant fields only.
        blocked = report['layers']['admin_roundtrip']['errors']
        self.assertTrue(any(e.startswith('hero-copy:') for e in blocked))
        self.assertFalse(any('wave-motif' in e for e in blocked))

    def test_same_literals_outside_the_signature_layer_are_still_flagged(self):
        self.write('apps/storefront.css', MOTIF_CSS)
        layer = self.contract_layer()
        self.assertEqual(layer['outcome'], 'failed')
        self.assertEqual({f['path'] for f in layer['findings']}, {'apps/storefront.css'})

    def test_merchant_fields_keep_full_requirements(self):
        del self.contract['fields'][0]['admin_surface']
        self.save()
        self.assertTrue(any('admin_surface' in e for e in h.validate_editability_plan(self.root)))
        self.contract['fields'] = []
        self.save()
        self.assertIn('editability fields must be nonempty', h.validate_editability_plan(self.root))

    def test_agency_entry_requires_owner_paths_rationale_and_no_admin_fields(self):
        mutations = {
            'owner': lambda e: e.update(owner='merchant'),
            'rationale': lambda e: e.pop('rationale'),
            'paths': lambda e: e.update(paths=[]),
            'admin_surface': lambda e: e.update(admin_surface='pretend editor'),
            'category': lambda e: e.update(category='copy'),
            'merchant_field_ids': lambda e: e.update(merchant_field_ids=['missing-field']),
        }
        original = copy.deepcopy(self.contract)
        for name, mutate in mutations.items():
            with self.subTest(mutation=name):
                self.contract = copy.deepcopy(original)
                mutate(self.contract['agency_owned'][0])
                self.save()
                self.assertTrue(h.validate_editability_plan(self.root), name)

    def test_agency_paths_must_stay_inside_the_signature_layer(self):
        for path in ['apps/reader.ts', '../escape', 'wordpress/themes/client-theme', LAYER['shopify' if self.platform == 'wordpress' else 'wordpress']]:
            with self.subTest(path=path):
                self.contract['agency_owned'][0]['paths'] = [path]
                self.save()
                self.assertTrue(h.validate_editability_plan(self.root), path)

    def test_planned_agency_path_validates_before_implementation_only(self):
        self.contract['agency_owned'][0]['paths'] = [self.layer + '/fonts']
        self.save()
        self.assertEqual(h.validate_editability_plan(self.root), [])
        self.assertTrue(any('agency_owned path missing' in e for e in self.contract_layer()['errors']))

    def test_agency_layer_cannot_carry_content_claims(self):
        for claim in ['<text>4.9 out of 5</text>', '<text>★★★★★</text>', '<text>1,200+ reviews</text>',
                      '<text>Only 3 left</text>', '<text>$49</text>', '<text>Sale ends in 02:00</text>', '<text>Bestseller</text>']:
            with self.subTest(claim=claim):
                self.write(self.layer + '/sticker.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + claim + '</svg>\n')
                layer = self.contract_layer()
                self.assertEqual(layer['outcome'], 'failed')
                self.assertTrue(any('content claims' in e for e in layer['errors']))
                self.assertTrue(any(f['path'] == self.layer + '/sticker.svg' for f in layer['findings']))

    def test_agency_layer_presentation_text_still_needs_merchant_content(self):
        self.write(self.layer + '/Marquee.tsx', 'export const Marquee = () => <span>Sit better every day</span>;\n')
        layer = self.contract_layer()
        self.assertEqual(layer['outcome'], 'failed')
        self.assertIn('literal presentation text', layer['findings'][0]['reasons'])

    def test_client_owned_literals_are_still_flagged_inside_the_layer(self):
        self.contract['forbidden_literals'] = ['Acme Seating']
        self.write(self.layer + '/brand.css', '/* Acme Seating */\n')
        self.assertIn('client-owned literal', self.contract_layer()['findings'][0]['reasons'])


class ShopifyEditabilitySplitTests(EditabilitySplitTests):
    platform = 'shopify'

    def test_public_signature_assets_are_part_of_the_layer(self):
        self.write('apps/storefront/public/signature/display.woff2', 'synthetic font fixture')
        self.contract['agency_owned'].append({'id': 'display-face', 'owner': 'agency', 'category': 'typography',
                                              'paths': ['apps/storefront/public/signature/display.woff2'],
                                              'rationale': 'Licensed display face chosen by the agency'})
        self.assertEqual(self.contract_layer()['outcome'], 'passed')


class SignatureRegionDesignTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        h.initialize(self.root, 'pilot', 'shopify')
        seed_readiness(self.root)
        h.atomic_json(self.root / 'context/requirements.json', [{'id': 'R1'}])
        self.contract = h.read_json(HERE / 'templates/client-design.example.json')
        self.contract['client_id'] = 'pilot'
        source = self.root / 'components/card.txt'
        source.parent.mkdir()
        source.write_text('synthetic component contract')
        for component in self.contract['components']: component['source'] = 'components/card.txt'

    def tearDown(self): self.tmp.cleanup()

    def save(self): h.atomic_json(self.root / 'context/design/client-design.json', self.contract)

    def signature(self): return next(c for c in self.contract['components'] if c.get('region') == 'signature')

    def test_template_ships_a_custom_signature_region(self):
        self.save()
        h.validate_design_contract(self.root)
        self.assertEqual(self.signature()['approach'], 'custom')

    def test_configured_starter_composition_fails(self):
        for component in self.contract['components']: component.pop('region', None)
        self.save()
        with self.assertRaisesRegex(h.HarnessError, 'signature region'):
            h.validate_design_contract(self.root)

    def test_signature_region_cannot_only_reuse_or_configure(self):
        for approach in ['reuse', 'configure']:
            with self.subTest(approach=approach):
                self.signature()['approach'] = approach
                self.save()
                with self.assertRaisesRegex(h.HarnessError, 'must be custom or extend'):
                    h.validate_design_contract(self.root)

    def test_extend_and_utility_configure_are_accepted(self):
        self.signature()['approach'] = 'extend'
        self.save()
        h.validate_design_contract(self.root)
        self.assertEqual(self.contract['components'][0]['approach'], 'configure')

    def test_unknown_region_rejected(self):
        self.signature()['region'] = 'hero'
        self.save()
        with self.assertRaisesRegex(h.HarnessError, 'invalid enum'):
            h.validate_design_contract(self.root)


if __name__ == '__main__':
    unittest.main()
