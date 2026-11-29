import copy
import importlib.util
import json
import os
import tempfile
import time
import unittest
from pathlib import Path

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('harness_seo_test', HERE / 'seo.py')
seo = importlib.util.module_from_spec(spec); spec.loader.exec_module(seo)

GOOD = {'schema_version': 1, 'run_id': '20261129-1412', 'outcome': {
    'images': {'total': 10, 'modern': 10, 'modern_share': 1.0},
    'hardcoded': {'findings': 0, 'critical': 0, 'prototype_catalog_active': False},
    'performance': {'pages_total': 2, 'pages_measured': 2, 'pages': [
        {'url': '/', 'after': {'performance': 0.9, 'seo': 1.0}, 'noise': {'performance': 0.02}},
        {'url': '/products/a', 'before': {'performance': 0.85, 'seo': 0.97}}]},
    'links': {'orphans': 0, 'max_click_depth': 3},
    'urls': {'violations': 0}}}


class SeoGateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.root = Path(self.tmp.name)

    def tearDown(self): self.tmp.cleanup()

    def card(self, card, run='20261129-141200-ab12', age=0):
        path = self.root / 'context/seo/runs' / run / 'scorecard.json'
        path.parent.mkdir(parents=True, exist_ok=True); path.write_text(json.dumps(card))
        if age: os.utime(path, (time.time() - age, time.time() - age))
        return path

    def changed(self, **paths):
        card = copy.deepcopy(GOOD)
        for dotted, value in paths.items():
            block, key = dotted.split('__')
            card['outcome'][block][key] = value
        return card

    def test_passes_on_defaults(self):
        self.card(GOOD)
        result = seo.validate(self.root)
        self.assertEqual(result, {'outcome': 'passed', 'failures': [], 'scorecard': 'context/seo/runs/20261129-141200-ab12/scorecard.json'})

    def test_fails_on_legacy_images(self):
        self.card(self.changed(images__modern_share=0.9))
        self.assertIn('images not WebP/AVIF', seo.validate(self.root)['failures'][0])

    def test_fails_on_active_prototype_catalog(self):
        self.card(self.changed(hardcoded__prototype_catalog_active=True))
        self.assertEqual(seo.validate(self.root)['failures'], ['prototype catalog active'])

    def test_fails_on_stale_scorecard(self):
        self.card(GOOD, age=2 * 86400)
        self.assertIn('stale', seo.validate(self.root)['failures'][0])

    def test_newest_run_wins(self):
        self.card(self.changed(urls__violations=3), run='20261128-090000-aaaa')
        self.card(GOOD, run='20261129-090000-bbbb')
        self.assertEqual(seo.validate(self.root)['outcome'], 'passed')

    def test_missing_scorecard_and_unmeasured_metrics_fail(self):
        self.assertIn('no scorecard', seo.validate(self.root)['failures'][0])
        card = copy.deepcopy(GOOD); del card['outcome']['links']
        self.card(card)
        failures = seo.validate(self.root)['failures']
        self.assertIn('not measured: outcome.links.orphans', failures)

    def test_lighthouse_uses_score_minus_noise(self):
        card = copy.deepcopy(GOOD); card['outcome']['performance']['pages'][0]['after']['performance'] = 0.81
        self.card(card)
        self.assertIn('Lighthouse performance 0.79 < 0.8 on /', seo.validate(self.root)['failures'])

    def test_thresholds_file_overrides_defaults(self):
        self.card(self.changed(images__modern_share=0.9, links__orphans=2))
        path = self.root / seo.THRESHOLDS; path.write_text(json.dumps({'modern_image_share_min': 0.85, 'orphans_max': 2}))
        self.assertEqual(seo.validate(self.root)['outcome'], 'passed')
        other = self.root / 'strict.json'; other.write_text(json.dumps({'orphans_max': 0}))
        self.assertEqual(len(seo.validate(self.root, other)['failures']), 2)
        other.write_text(json.dumps({'unknown_key': 1}))
        self.assertIn('unknown threshold', seo.validate(self.root, other)['failures'][0])

    def test_example_template_matches_defaults(self):
        self.assertEqual(json.loads((HERE / 'templates/seo-thresholds.example.json').read_text()), seo.DEFAULTS)


if __name__ == '__main__': unittest.main()
