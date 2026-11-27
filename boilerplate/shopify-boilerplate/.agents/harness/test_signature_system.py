"""Signature-system and art-direction regressions; validators cannot judge aesthetics."""
import copy
import importlib.util
from pathlib import Path
import re
import tempfile
import unittest
from tests.readiness_fixture import seed_readiness

HERE=Path(__file__).parent
spec=importlib.util.spec_from_file_location('signature_cli',HERE/'cli.py')
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

REFERENCE_IDS=['175096ad5abae6faff09ad713beae894','1a333639f3cf1025a5e6232813be748d','31dd303f593b9ff31a42cf3ef983932e',
 '35da72ac807d04d47c2b35719823d1f1','403debe2006672d6f71a4b275a9c394d','6227e400953ae2a81c259163869547d0',
 '74489bb41d6a31e45a7afaa0398b3f06','7ea431a6a1e927ffd84964d3830370fb','801b436f6240869fb6c804178fb7bfb4',
 'a37f48869d72926aec60a4316bdd998d','daade9ae4d8d43900601969e49356704','videoframe_7767']

class SignatureSystemTests(unittest.TestCase):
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
    def check(self):
        h.atomic_json(self.root/'context/design/client-design.json',self.contract)
        return h.validate_design_contract(self.root)
    def choice(self,element):
        return next(c for c in self.contract['signature_system']['choices'] if c['element']==element)

    def test_example_signature_system_passes(self):
        self.check()
        self.assertGreaterEqual(len(self.contract['signature_system']['choices']),h.SIGNATURE_MIN_CHOICES)

    def test_missing_signature_system_rejected(self):
        self.contract.pop('signature_system')
        with self.assertRaisesRegex(h.HarnessError,'signature_system'):self.check()

    def test_fewer_than_five_choices_rejected(self):
        self.contract['signature_system']['choices']=self.contract['signature_system']['choices'][:4]
        with self.assertRaises(h.HarnessError):self.check()

    def test_duplicate_elements_do_not_count_twice(self):
        choices=self.contract['signature_system']['choices'][:4]
        choices.append({**copy.deepcopy(choices[0])});self.contract['signature_system']['choices']=choices
        with self.assertRaisesRegex(h.HarnessError,'duplicate signature'):self.check()

    def test_unknown_element_or_surface_rejected(self):
        original=copy.deepcopy(self.contract)
        self.contract['signature_system']['choices'][0]['element']='vibe'
        with self.assertRaises(h.HarnessError):self.check()
        self.contract=original;self.contract['signature_system']['choices'][0]['surfaces']=['everywhere']
        with self.assertRaises(h.HarnessError):self.check()

    def test_adjective_and_placeholder_values_rejected(self):
        original=copy.deepcopy(self.contract)
        for value in ['neutral','Clean','modern','minimal','TBD','tbd later','Clean, modern and minimal','Neutral palette',
                      'Warm premium editorial feel','Bold playful cards','Modern sans','REPLACE_WITH_FACE','Something soft?',' ']:
            with self.subTest(value=value):
                self.contract=copy.deepcopy(original);self.choice('display_face')['value']=value
                with self.assertRaises(h.HarnessError):self.check()

    def test_concrete_values_accepted(self):
        for value in ['Inter 800','Big Shoulders Display 800 uppercase at clamp(4rem, 11vw, 10rem)','Fraunces 9pt optical 900 italic for range titles']:
            with self.subTest(value=value):
                self.choice('display_face')['value']=value;self.check()

    def test_palette_needs_three_color_values(self):
        self.choice('palette_roles')['value']='Ink #111111 and signal #FF4F1F used on bands'
        with self.assertRaisesRegex(h.HarnessError,'palette_roles'):self.check()
        self.choice('palette_roles')['value']='canvas var(--brand-canvas); ink oklch(20% 0.02 260); signal rgb(255 79 31) full-bleed band'
        self.check()

    def test_motif_must_recur_on_three_page_types(self):
        self.choice('recurring_motif')['surfaces']=['home','global','pdp']
        with self.assertRaisesRegex(h.HarnessError,'recurring_motif'):self.check()

    def test_empty_rationale_or_surfaces_rejected(self):
        original=copy.deepcopy(self.contract)
        self.contract['signature_system']['choices'][0]['rationale']=' '
        with self.assertRaises(h.HarnessError):self.check()
        self.contract=original;self.contract['signature_system']['choices'][0]['surfaces']=[]
        with self.assertRaises(h.HarnessError):self.check()


class ArtDirectionDocTests(unittest.TestCase):
    doc=(HERE/'ART-DIRECTION.md').read_text()

    def test_every_reference_is_annotated(self):
        for ref in REFERENCE_IDS:
            with self.subTest(ref=ref):self.assertRegex(self.doc,r'### '+re.escape(ref)+r'\b')
        self.assertEqual(self.doc.count('- **Carry over:**'),len(REFERENCE_IDS))

    def test_required_sections_present(self):
        for heading in ['What "bold" means','Generic anti-patterns','The required signature system','Industry feel, page by page',
                        'Truth guardrails apply to content, not to visual boldness','Platform notes']:
            with self.subTest(heading=heading):self.assertIn(heading,self.doc)
        for industry in ['Furniture / office seating','Beverage / food','Beauty / skincare','Apparel / fashion']:
            with self.subTest(industry=industry):self.assertIn('### '+industry,self.doc)
        for element in ['display_face','palette_roles','shape_language','recurring_motif','card_treatment','hero_scene','imagery_treatment','motion_personality']:
            with self.subTest(element=element):self.assertIn('`'+element+'`',self.doc)

    def test_design_skill_reads_art_direction_first(self):
        skill=(HERE.parent/'skills/ecom-design/SKILL.md').read_text()
        links=re.findall(r'\]\(\.\./\.\./harness/([A-Z-]+\.md)\)',skill)
        design_docs=[l for l in links if l not in {'CONTRACT.md','PLATFORM.md'}]
        self.assertEqual(design_docs[0],'ART-DIRECTION.md')

    def test_caps_on_ambition_removed(self):
        for name in ['DESIGN.md','THREE-INPUTS.md']:
            text=(HERE/name).read_text()
            with self.subTest(doc=name):
                self.assertNotIn('force novelty',text);self.assertNotIn('neutral decoration',text)
                self.assertIn('ART-DIRECTION.md',text)

if __name__=='__main__':unittest.main()
