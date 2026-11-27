"""ecom-assets gate: factual PDP truth, art-directed provenance/QA records, baked-in labels, visible captions."""
import copy
import hashlib
import importlib.util
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('assets_cli', HERE/'cli.py')
h = importlib.util.module_from_spec(spec); spec.loader.exec_module(h)


def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def design_sha(value): return h.design_record_module().value_hash(value)


class AssetGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.root = Path(self.tmp.name)
        h.initialize(self.root, 'pilot', 'shopify')
        self.record = {'schema_version': 1, 'client_id': 'pilot', 'design': {'approved': True}, 'quality_plan': {'note': 'v1'}}
        self.put_record()
        self.photo = self.put('context/data/products/chair/01-front.jpg', b'factual-photo')
        self.render = self.put('context/media/art-directed/chair/chair-hero-01.png', b'art-directed-render')
        self.put('context/media/qa/chair.json', b'{"renders": {}}')
        self.brief = h.read_json(HERE/'templates/asset-brief.example.json')
        self.brief['client_id'] = 'pilot'
        self.brief['direction']['source']['sha256'] = design_sha(self.record['design'])
        product = self.brief['products'][0]
        product['id'] = 'chair'
        product['factual_images'] = [{'path': 'context/data/products/chair/01-front.jpg', 'sha256': sha(self.photo)}]
        self.save_brief()
        self.manifest = h.read_json(HERE/'templates/asset-manifest.example.json')
        self.manifest['client_id'] = 'pilot'
        factual, art = self.manifest['assets']
        factual.update(id='chair-factual-01', product_id='chair', path='context/data/products/chair/01-front.jpg', sha256=sha(self.photo))
        art.update(id='chair-hero', product_id='chair', path='context/media/art-directed/chair/chair-hero-01.png', sha256=sha(self.render))
        art['source'] = {'path': factual['path'], 'sha256': factual['sha256']}
        art['provenance']['admin_field'] = 'custom.asset_provenance'
        art['qa']['record'] = {'path': 'context/media/qa/chair.json', 'sha256': sha(self.root/'context/media/qa/chair.json')}
        self.save()

    def tearDown(self): self.tmp.cleanup()

    def put(self, rel, data):
        p = self.root/rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(data); return p

    def put_record(self):
        h.atomic_json(self.root/'context/design/design-record.json', self.record)

    def save_brief(self):
        h.atomic_json(self.root/'context/media/asset-brief.json', self.brief)

    def save(self):
        brief_sha = sha(self.root/'context/media/asset-brief.json')
        self.manifest['brief']['sha256'] = brief_sha
        for a in self.manifest['assets']:
            if 'generation' in a: a['generation']['brief_sha256'] = brief_sha
        h.atomic_json(self.root/'context/media/asset-manifest.json', self.manifest)

    def art(self): return self.manifest['assets'][1]

    def rejects(self, message):
        with self.assertRaisesRegex(h.HarnessError, message): h.validate_assets(self.root)

    def test_templates_pass_and_count_roles(self):
        result = h.validate_assets(self.root)
        self.assertEqual((result['outcome'], result['factual'], result['art_directed'], result['brief_products']), ('passed', 1, 1, 1))

    def test_manifest_optional_unless_required(self):
        (self.root/'context/media/asset-manifest.json').unlink()
        self.assertEqual(h.validate_assets(self.root)['manifest'], 'absent')
        with self.assertRaisesRegex(h.HarnessError, 'asset manifest required'): h.validate_assets(self.root, require=True)

    def test_stage_gate_requires_manifest_at_verify_and_once_a_brief_exists(self):
        (self.root/'context/media/asset-manifest.json').unlink()
        # implement with a brief: deleting the manifest does not skip the gate.
        with self.assertRaisesRegex(h.HarnessError, 'asset manifest required'): h.validate_stage_assets(self.root, 'implement')
        for stage in ['verify', 'release', 'ecom-verify']:
            with self.subTest(stage=stage), self.assertRaisesRegex(h.HarnessError, 'asset manifest required'): h.validate_stage_assets(self.root, stage)
        # No brief: implement may proceed without imagery work; verify still requires the manifest.
        (self.root/'context/media/asset-brief.json').unlink()
        self.assertEqual(h.validate_stage_assets(self.root, 'implement')['manifest'], 'absent')
        self.assertIsNone(h.validate_stage_assets(self.root, 'design'))
        with self.assertRaisesRegex(h.HarnessError, 'asset manifest required'): h.validate_stage_assets(self.root, 'verify')

    def test_pdp_primary_and_gallery_must_be_factual(self):
        for usage in ('pdp_primary', 'pdp_gallery'):
            self.art()['usage'] = ['hero', usage]; self.save()
            self.rejects('PDP primary/gallery images must be factual')
        self.art()['usage'] = ['hero', 'pdp_context']; self.save()
        self.assertEqual(h.validate_assets(self.root)['outcome'], 'passed')

    def test_art_directed_product_needs_factual_pdp_primary(self):
        self.manifest['assets'][0]['usage'] = ['pdp_gallery']; self.save()
        self.rejects('need a factual pdp_primary')

    def test_factual_images_are_client_originals(self):
        factual = self.manifest['assets'][0]
        factual['generation'] = dict(self.art()['generation']); self.save()
        self.rejects('factual image cannot carry a generation record')
        del factual['generation']
        moved = self.put('context/media/art-directed/chair/fake-factual.png', b'factual-photo')
        factual['path'] = 'context/media/art-directed/chair/fake-factual.png'; factual['sha256'] = sha(moved); self.save()
        self.rejects('client originals')

    def test_art_directed_source_must_trace_to_recorded_factual_photo(self):
        self.photo.write_bytes(b'changed photo')
        self.rejects('hash mismatch')
        self.photo.write_bytes(b'factual-photo')
        self.manifest['assets'][0]['product_id'] = 'other'; self.manifest['assets'][0]['usage'] = ['pdp_primary']; self.save()
        self.rejects('recorded factual image of the same product')

    def test_generation_bound_to_current_brief(self):
        self.save(); self.art()['generation']['brief_sha256'] = '1'*64
        h.atomic_json(self.root/'context/media/asset-manifest.json', self.manifest)
        self.rejects('stale asset brief')

    def test_qa_gates_record_geometry_and_colour_fidelity(self):
        for key, value in (('fidelity', 'fail'), ('approved', False), ('creative', 'fail'), ('factual', 'fail')):
            original = copy.deepcopy(self.manifest)
            self.art()['qa'][key] = value; self.save()
            self.rejects('image_agent QA must be approved')
            self.manifest = original
        del self.art()['qa']['fidelity']; self.save()
        self.rejects('image_agent QA')

    def test_provenance_never_visible(self):
        self.art()['provenance']['visible'] = True; self.save()
        self.rejects('provenance must be non-visible')
        self.art()['provenance']['visible'] = False
        self.art()['caption'] = 'Generated room concept · seating inspiration'; self.save()
        self.rejects('visible caption carries internal provenance')
        self.art()['caption'] = 'Our studio favourite'; self.save()
        self.rejects('carry no visible caption')
        del self.art()['caption']; del self.art()['provenance']['admin_field']; self.save()
        self.rejects('admin_field')
        self.art()['provenance']['record'] = 'alt_context'; self.save()
        self.assertEqual(h.validate_assets(self.root)['outcome'], 'passed')

    def test_baked_in_text_and_shot_labels_rejected(self):
        self.art()['qa']['baked_text']['result'] = 'detected'; self.save()
        self.rejects('baked-in text detected')
        self.art()['qa']['baked_text']['result'] = 'none'
        for token in ('1 Hero', 'Hero 01', 'Seat Height 45-55 cm (Estimated)'):
            self.art()['qa']['baked_text']['tokens'] = [token]; self.save()
            self.rejects('baked-in shot/spec label')
        self.manifest['assets'][0]['qa']['baked_text']['tokens'] = ['3 Lifestyle']; self.art()['qa']['baked_text']['tokens'] = []; self.save()
        self.rejects('chair-factual-01: baked-in shot/spec label')

    def test_art_directed_outputs_never_overwrite_product_inputs(self):
        hero = self.put('context/data/products/chair/hero.png', b'art-directed-render')
        self.art()['path'] = 'context/data/products/chair/hero.png'; self.art()['sha256'] = sha(hero); self.save()
        self.rejects('never in product input folders')

    def test_brief_bound_to_approved_direction_and_factual_photos(self):
        self.record['quality_plan']['note'] = 'v2'; self.put_record()
        self.assertEqual(h.validate_assets(self.root)['outcome'], 'passed')  # only the design section binds
        self.record['design']['approved'] = 'changed'; self.put_record()
        self.rejects('approved direction .*design section')
        self.record['design']['approved'] = True; self.put_record()
        self.brief['products'][0]['factual_images'] = [{'path': 'context/media/art-directed/chair/chair-hero-01.png', 'sha256': sha(self.render)}]
        self.save_brief(); self.save()
        self.rejects('factual source image for chair outside context/data/products/')

    def test_direction_section_and_legacy_file_pointer(self):
        source = self.brief['direction']['source']
        source['path'] = 'context/design/brief.md'; self.save_brief(); self.save()
        self.rejects('section is only valid with path context/design/design-record.json')
        legacy = self.put('context/design/client-design.json', b'{"approved": true}')
        self.brief['direction']['source'] = {'path': 'context/design/client-design.json', 'sha256': sha(legacy)}
        self.save_brief(); self.save()
        self.assertEqual(h.validate_assets(self.root)['outcome'], 'passed')
        self.put('context/design/client-design.json', b'{"approved": "changed"}')
        self.rejects('approved direction .*hash mismatch')

    def test_zero_aspect_is_rejected_not_a_crash(self):
        d = self.brief['products'][0]['deliverables'][0]
        for aspect in ['1:0', '0:1', '0.0:4']:
            with self.subTest(aspect=aspect):
                d['aspect'] = aspect; self.save_brief(); self.save()
                self.rejects('aspect: invalid pattern')
                # The validator guards the division even if a record bypasses the schema.
                spec = importlib.util.spec_from_file_location('assets_direct', HERE/'assets.py'); module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
                project = h.read_json(self.root/'context/project.json')
                with self.assertRaisesRegex(ValueError, 'positive aspect ratio'): module.validate_brief(self.root, lambda *a: [], h.inside, h.read_json, project)

    def test_brief_rejects_mismatched_size_and_provenance_copy(self):
        d = self.brief['products'][0]['deliverables'][0]
        d['width'] = 1000; self.save_brief(); self.save()
        self.rejects('size does not match its aspect')
        d['width'] = 1600; d['alt'] = 'AI-generated chair in a room'; self.save_brief(); self.save()
        self.rejects('provenance wording')

    def test_visible_provenance_caption_in_source_rejected_but_alt_allowed(self):
        ok = ('<div class="hero"><img src="hero.webp" alt="Generated concept: mesh chair in a warm office" '
              'data-provenance="generated room concept"><!-- generated room concept --></div>')
        self.put('apps/storefront/app/sections/hero.tsx', ok.encode())
        self.put('context/design/previews/home/index.html', b'<img alt="AI-generated scene" src="a.webp">')
        self.assertEqual(h.validate_assets(self.root)['outcome'], 'passed')
        leak = b'<div class="hero-slide__scene"><img src="a.webp" alt="x"><span class="note">GENERATED ROOM CONCEPT \xc2\xb7 SEATING INSPIRATION</span></div>'
        self.put('context/design/previews/revamp/hero-slider.php', leak)
        self.rejects('visible provenance captions.*hero-slider.php:1')
        (self.root/'context/design/previews/revamp/hero-slider.php').unlink()
        self.put('modules/storefront/render.php', b"<?php echo esc_html__('AI-generated image', 'x'); ?>")
        self.rejects('modules/storefront/render.php')

    def test_shipped_boilerplate_has_no_visible_provenance_captions(self):
        module_spec = importlib.util.spec_from_file_location('harness_assets_scan', HERE/'assets.py')
        module = importlib.util.module_from_spec(module_spec); module_spec.loader.exec_module(module)
        self.assertEqual(module.scan_visible_provenance(HERE.parents[1]), [])

    def test_cli_command_reports_gate_failure(self):
        self.assertEqual(h.main(['--root', str(self.root), 'validate-assets', '--require']), 0)
        self.art()['usage'] = ['pdp_primary']; self.save()
        self.assertEqual(h.main(['--root', str(self.root), 'validate-assets']), 1)
        # implement and later checkpoints run the same gate through validate_stage_assets
        self.assertIn("validate_stage_assets(root,stage)", (HERE/'cli.py').read_text())


if __name__ == '__main__':
    unittest.main()
