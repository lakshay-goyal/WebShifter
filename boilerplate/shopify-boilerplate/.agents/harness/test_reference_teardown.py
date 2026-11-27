"""Reference teardown gates. Synthetic fixtures; passing never certifies a real teardown is accurate."""
import contextlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest

from tests import teardown_fixture

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('teardown_cli', HERE / 'cli.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
t = h.reference_teardown_module()


class TeardownRuleTests(unittest.TestCase):
    def setUp(self):
        self.td = teardown_fixture.example_teardown()

    def check(self):
        t.check_teardown(self.td, 'fixture')

    def test_shipped_template_is_a_valid_complete_teardown(self):
        template = h.read_json(HERE / 'templates/reference-observations.example.json')
        self.assertEqual(h.schema_errors(template, 'reference-observations'), [])
        self.assertEqual(template['schema_version'], t.SCHEMA_VERSION)
        t.validate(template, {})

    def test_needs_three_signature_moves(self):
        self.td['signature_moves'] = self.td['signature_moves'][:2]
        keep = {m['id'] for m in self.td['signature_moves']}
        self.td['carry_over'] = [c for c in self.td['carry_over'] if c['move_id'] in keep]
        self.td['component_mapping'] = [c for c in self.td['component_mapping'] if c['move_id'] in keep]
        self.td['do_not_copy'] = [d for d in self.td['do_not_copy'] if d.get('move_id') in keep or 'move_id' not in d]
        with self.assertRaisesRegex(ValueError, 'at least 3 signature_moves'):
            self.check()
        errors = h.schema_errors({'schema_version': 2, 'pages': [], 'images': [
            teardown_fixture.image_entry('context/assets/moodboard/a.png', '0' * 64) | {'teardown': self.td}]},
            'reference-observations')
        self.assertTrue(any('signature_moves: too few items' in e for e in errors), errors)

    def test_duplicate_moves_do_not_count(self):
        self.td['signature_moves'][1]['move'] = self.td['signature_moves'][0]['move'].upper()
        with self.assertRaisesRegex(ValueError, 'distinct moves'):
            self.check()

    def test_needs_two_distinct_carry_overs_with_known_moves(self):
        first = self.td['carry_over'][0]
        self.td['carry_over'] = [first, dict(first)]
        with self.assertRaisesRegex(ValueError, 'at least 2 carry_over'):
            self.check()
        self.td['carry_over'] = [first, {'move_id': 'invented-move', 'rebuild': 'Synthetic'}]
        with self.assertRaisesRegex(ValueError, 'unknown signature move: invented-move'):
            self.check()

    def test_carry_over_needs_component_mapping(self):
        carried = self.td['carry_over'][0]['move_id']
        self.td['component_mapping'] = [m for m in self.td['component_mapping'] if m['move_id'] != carried]
        with self.assertRaisesRegex(ValueError, 'lacks a component_mapping: ' + carried):
            self.check()

    def test_treatments_are_not_trade_dress(self):
        # The Heeman failure mode: bold treatments logged as "do not copy".
        for asset in ['Captured campaign colour palette', 'Their typography', 'The split hero layout',
                      'Hand-drawn illustration style', 'Saturated colour blocking', 'Wavy section dividers',
                      'Oversized display type scale', 'Lime and periwinkle accent colors']:
            with self.subTest(asset=asset):
                self.td['do_not_copy'] = [{'category': 'artwork', 'asset': asset, 'reason': 'Synthetic'}]
                with self.assertRaisesRegex(ValueError, 'treatment is not trade dress'):
                    self.check()

    def test_treatment_words_allowed_when_tied_to_a_specific_asset(self):
        for asset in ['Orange G pattern tile artwork in their brand palette',
                      'Avocado label illustration and its colour fills',
                      'Hero photograph composition with the three bottles']:
            with self.subTest(asset=asset):
                self.td['do_not_copy'] = [{'category': 'artwork', 'asset': asset, 'reason': 'Synthetic'}]
                self.check()

    def test_trade_dress_must_be_a_whole_combination(self):
        self.td['do_not_copy'] = [{'category': 'trade_dress_combination', 'asset': 'Brand palette',
                                   'reason': 'Synthetic', 'combination': ['palette']}]
        with self.assertRaisesRegex(ValueError, 'at least 3 combined dimensions'):
            self.check()
        combo = {'category': 'trade_dress_combination', 'asset': 'Palette, type and layout together', 'reason': 'Synthetic',
                 'combination': ['palette', 'typography', 'layout']}
        self.td['do_not_copy'] = [combo]
        self.check()
        self.td['do_not_copy'] = [combo, dict(combo)]
        with self.assertRaisesRegex(ValueError, 'one brand trade_dress_combination'):
            self.check()
        self.td['do_not_copy'] = [{'category': 'logo', 'asset': 'Logo', 'reason': 'Synthetic', 'combination': ['palette']}]
        with self.assertRaisesRegex(ValueError, 'combination applies only'):
            self.check()

    def test_every_signature_move_in_do_not_copy_is_rejected(self):
        self.td['do_not_copy'] = [{'category': 'artwork', 'asset': 'Artwork behind ' + m['id'], 'reason': 'Synthetic',
                                   'move_id': m['id']} for m in self.td['signature_moves']]
        with self.assertRaisesRegex(ValueError, 'every signature move is in do_not_copy'):
            self.check()

    def test_do_not_copy_matching_move_text_counts_as_blocking_it(self):
        moves = self.td['signature_moves']
        for index, move in enumerate(moves):
            move['move'] = 'Synthetic mascot artwork number ' + str(index)
        self.td['do_not_copy'] = [{'category': 'artwork', 'asset': m['move'].upper(), 'reason': 'Synthetic'} for m in moves[1:]]
        self.td['do_not_copy'].append({'category': 'photography', 'asset': 'Hero photo', 'reason': 'Synthetic',
                                       'move_id': moves[0]['id']})
        with self.assertRaisesRegex(ValueError, 'every signature move is in do_not_copy'):
            self.check()
        self.td['do_not_copy'].pop()
        self.check()

    def test_palette_coverage_and_type_roles(self):
        self.td['palette_clusters'][0]['coverage_pct'] = 90
        with self.assertRaisesRegex(ValueError, 'coverage'):
            self.check()
        self.td = teardown_fixture.example_teardown()
        for spec_ in self.td['type_specimen']:
            spec_['role'] = 'body'
        with self.assertRaisesRegex(ValueError, '2 distinct type roles'):
            self.check()


def research_record(sites):
    """Synthetic research + urls manifest: sites = [(id, priority, {page_type: count})]."""
    manifest = {'references': [{'id': rid, 'kind': 'storefront', 'priority': priority} for rid, priority, _ in sites]}
    references = []
    for rid, _, types in sites:
        pages = []
        for page_type, count in types.items():
            for index in range(count):
                for viewport in ('mobile', 'desktop'):
                    pages.append({'page_type': page_type, 'viewport': viewport, 'screenshot': {
                        'path': f'context/design/reference-research/{rid}/{page_type}-{index}-{viewport}.png',
                        'sha256': h.digest(f'{rid}{page_type}{index}{viewport}'.encode())}})
        references.append({'id': rid, 'status': 'inspected', 'pages': pages})
    return {'references': references}, manifest


class TeardownScopeTests(unittest.TestCase):
    """A 40-page crawl per site must not demand 40 teardowns: breadth slots plus depth for 3 primaries."""
    BIG = {'home': 1, 'collection': 4, 'product': 12, 'cart': 1, 'about': 1, 'blog': 3, 'search': 1, 'other': 2}

    def test_supporting_reference_needs_only_core_slots_at_both_widths(self):
        crawled = t.crawled_pages(*research_record([('big', 'supporting', self.BIG)]))
        self.assertEqual(len(crawled), 50)
        self.assertEqual(t.required_slots(crawled), {('big', kind, vp) for kind in ('home', 'collection', 'product', 'cart')
                                                     for vp in ('mobile', 'desktop')})
        pages = teardown_fixture.slot_entries(crawled)
        self.assertEqual(len(pages), 8)
        t.validate(teardown_fixture.manifest(pages=pages), crawled)
        with self.assertRaisesRegex(ValueError, 'coverage incomplete.*missing: big/cart/desktop'):
            t.validate(teardown_fixture.manifest(pages=[p for p in pages if (p['page_type'], p['viewport']) != ('cart', 'desktop')]), crawled)

    def test_about_replaces_cart_when_no_cart_was_captured(self):
        crawled = t.crawled_pages(*research_record([('nocart', 'supporting', {'home': 1, 'collection': 1, 'product': 2, 'about': 1, 'blog': 1})]))
        self.assertIn(('nocart', 'about', 'mobile'), t.required_slots(crawled))
        self.assertNotIn(('nocart', 'blog', 'mobile'), t.required_slots(crawled))

    def test_up_to_three_primary_references_get_deep_teardowns(self):
        sites = [(f'p{i}', 'primary', self.BIG) for i in range(4)] + [('s0', 'supporting', self.BIG)]
        crawled = t.crawled_pages(*research_record(sites))
        slots = t.required_slots(crawled)
        for rid in ('p0', 'p1', 'p2'):
            self.assertEqual({kind for r, kind, _ in slots if r == rid}, set(self.BIG) - {'other'})
        for rid in ('p3', 's0'):
            self.assertEqual({kind for r, kind, _ in slots if r == rid}, {'home', 'collection', 'product', 'cart'})
        # One teardown per slot, not per screenshot: 3 x 7 x 2 deep + 2 x 4 x 2 breadth.
        self.assertEqual(len(slots), 58)
        t.validate(teardown_fixture.manifest(pages=teardown_fixture.slot_entries(crawled)), crawled)

    def test_extra_teardowns_allowed_but_stale_ones_fail(self):
        crawled = t.crawled_pages(*research_record([('big', 'supporting', self.BIG)]))
        extra = next(path for path, page in crawled.items() if page['page_type'] == 'blog')
        pages = teardown_fixture.slot_entries(crawled)
        pages.append({'reference_id': 'big', 'page_type': 'blog', 'viewport': crawled[extra]['viewport'],
                      'evidence': dict(crawled[extra]['screenshot']), 'teardown': teardown_fixture.example_teardown()})
        t.validate(teardown_fixture.manifest(pages=pages), crawled)
        pages[-1] = {**pages[-1], 'evidence': {'path': 'context/design/reference-research/big/gone.png', 'sha256': '0' * 64}}
        with self.assertRaisesRegex(ValueError, 'not in reference-research.json'):
            t.validate(teardown_fixture.manifest(pages=pages), crawled)


class TeardownManifestTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.path = self.root / 'context/design/reference-observations.json'
        self.image = self.root / 'context/assets/moodboard/hero.jpg'
        self.image.parent.mkdir(parents=True)
        self.image.write_bytes(b'synthetic moodboard image fixture')

    def tearDown(self):
        self.tmp.cleanup()

    def save(self, value):
        h.atomic_json(self.path, value)

    def entry(self):
        return teardown_fixture.image_entry('context/assets/moodboard/hero.jpg', h.digest(self.image.read_bytes()))

    def test_supplied_image_needs_a_teardown(self):
        self.save(teardown_fixture.manifest())
        with self.assertRaisesRegex(h.HarnessError, r'images\[\] is empty.*hero.jpg'):
            h.validate_reference_observations(self.root)
        self.save(teardown_fixture.manifest([self.entry()]))
        self.assertEqual(len(h.validate_reference_observations(self.root)['images']), 1)

    def test_free_text_v1_manifest_is_retired(self):
        self.save({'schema_version': 1, 'images': [{'path': 'context/assets/moodboard/hero.jpg',
            'sha256': h.digest(self.image.read_bytes()), 'observations': 'Do not copy this exact trade dress.',
            'intended_use': 'x', 'rights_status': 'reference_only', 'provenance': 'x'}]})
        with self.assertRaisesRegex(h.HarnessError, 'schema_version 1.*retired'):
            h.validate_reference_observations(self.root)

    def test_free_text_observations_field_rejected_in_v2(self):
        item = self.entry()
        item['observations'] = 'Free text instead of a teardown'
        self.save(teardown_fixture.manifest([item]))
        with self.assertRaisesRegex(h.HarnessError, 'unexpected observations'):
            h.validate_reference_observations(self.root)

    def test_image_teardown_rules_apply_through_cli(self):
        item = self.entry()
        item['teardown']['do_not_copy'].append({'category': 'artwork', 'asset': 'The colour palette', 'reason': 'x'})
        self.save(teardown_fixture.manifest([item]))
        with self.assertRaisesRegex(h.HarnessError, 'hero.jpg.*treatment is not trade dress'):
            h.validate_reference_observations(self.root)

    def test_concept_validation_needs_the_research_teardowns_first(self):
        # Teardowns belong to ecom-research, so validate-concept refuses to run without them.
        h.initialize(self.root, 'pilot', 'shopify')
        err = io.StringIO()
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(h.main(['--root', str(self.root), 'validate-concept']), 1)
        self.assertIn('reference observations manifest required', err.getvalue())
        self.save(teardown_fixture.manifest([self.entry()]))
        err = io.StringIO()
        with contextlib.redirect_stderr(err), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(h.main(['--root', str(self.root), 'validate-concept']), 1)
        self.assertIn('concept directions required', err.getvalue())

    def test_no_inputs_defaults_to_empty_v2(self):
        self.image.unlink()
        self.assertEqual(h.validate_reference_observations(self.root), {'schema_version': 2, 'images': [], 'pages': []})


if __name__ == '__main__':
    unittest.main()
