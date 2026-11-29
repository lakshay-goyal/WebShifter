"""Seeded-defect benchmark (spec E5): the deterministic checks must find the defects planted in
tests/fixtures/benchmark/*, their changes must remove them, and clean decoys must stay clean.

Hermetic: no model, no network (seo_pipeline.local_audit.audit_findings runs exploration source-only)."""

import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('score_fixtures', ROOT / 'scripts' / 'score_fixtures.py')
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)

REQUIREMENTS = {'images_modern', 'no_hardcoded', 'performance_report', 'url_structure', 'internal_links', 'content'}


class MatchesTests(unittest.TestCase):
    defect = {'id': 'X', 'check': 'hardcoded', 'file': 'app/routes/home.tsx', 'locator': {'line': 18}}

    def finding(self, **extra):
        return {'check': 'hardcoded', 'file': 'app/routes/home.tsx', 'line': None, **extra}

    def test_line_tolerance_is_two(self):
        for line, expected in ((18, True), (16, True), (20, True), (15, False), (21, False), (None, False)):
            self.assertEqual(scorer.matches(self.defect, self.finding(line=line)), expected, line)

    def test_check_and_file_must_agree(self):
        self.assertFalse(scorer.matches(self.defect, {**self.finding(line=18), 'check': 'image_format'}))
        self.assertFalse(scorer.matches(self.defect, {**self.finding(line=18), 'file': 'app/routes/product.tsx'}))
        self.assertTrue(scorer.matches(self.defect, {**self.finding(line=18), 'file': './app/routes/home.tsx'}))

    def test_symbol_and_route_locators(self):
        by_symbol = {**self.defect, 'locator': {'symbol': 'meta'}}
        self.assertTrue(scorer.matches(by_symbol, self.finding(symbol='meta')))
        self.assertFalse(scorer.matches(by_symbol, self.finding(symbol='loader')))
        by_route = {**self.defect, 'locator': {'route': '/products/:handle'}}
        self.assertTrue(scorer.matches(by_route, self.finding(route='/products/[handle]/')))
        self.assertTrue(scorer.matches({**by_route, 'locator': {'route': '/search'}}, self.finding(route='search')))
        self.assertFalse(scorer.matches(by_route, self.finding(route='/collections/:handle')))

    def test_related_files_match_on_file_and_decoys_on_any_check(self):
        defect = {**self.defect, 'related_files': ['app/components/seo/ProductJsonLd.tsx']}
        self.assertTrue(scorer.matches(defect, self.finding(file='app/components/seo/ProductJsonLd.tsx')))
        decoy = {'id': 'D', 'decoy': True, 'file': 'public/logo.svg', 'locator': {}}
        self.assertEqual(scorer.decoy_hits([decoy], [{'check': 'image_format', 'file': 'public/logo.svg'}]),
                         [{'defect_id': 'D', 'check': 'image_format', 'file': 'public/logo.svg'}])


class BenchmarkFixtureTests(unittest.TestCase):
    def test_fixtures_cover_every_requirement_with_a_holdout_split_and_decoys(self):
        names = scorer.benchmark_names()
        self.assertEqual(set(names), {'hydrogen-store', 'wp-block-woo'})
        for name in names:
            defects = scorer.load_defects(name)
            planted = [d for d in defects if not d.get('decoy')]
            self.assertEqual({d['requirement'] for d in planted}, REQUIREMENTS, name)
            self.assertGreaterEqual(sum(d.get('decoy', False) for d in defects), 3, name)
            holdout = sum(d['split'] == 'holdout' for d in planted) / len(planted)
            self.assertTrue(0.2 <= holdout <= 0.45, (name, holdout))
            for d in planted:
                self.assertIn(d['kind'], ('deterministic', 'model'), d['id'])
                self.assertTrue((scorer.BENCHMARK / name / d['file']).is_file(), (name, d['id']))


class DefectBenchmarkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.results = scorer.run_defects(split='all')  # deterministic defects only

    def test_every_check_meets_f1(self):
        low = {c: r['f1'] for c, r in self.results['by_check'].items()
               if r['f1'] < scorer.DEFECT_TARGETS['f1_min_per_check']}
        self.assertEqual(low, {}, json.dumps({n: f['fp'][:10] for n, f in self.results['fixtures'].items()})[:3000])

    def test_fix_pass_rate(self):
        failed = {n: {i: d['fix'] for i, d in f['defects'].items() if d['fix'] and not d['fix']['ok']}
                  for n, f in self.results['fixtures'].items()}
        self.assertGreaterEqual(self.results['fix_pass_rate'], scorer.DEFECT_TARGETS['fix_pass_rate'], failed)

    def test_no_decoy_findings(self):
        self.assertEqual(self.results['decoy_hits'], [])

    def test_result_contract(self):
        self.assertEqual(set(self.results), {'by_check', 'micro', 'fix_pass_rate', 'decoy_hits', 'pending', 'fixtures',
                                             'split'})
        for row in self.results['by_check'].values():
            self.assertEqual(set(row), {'tp', 'fp', 'fn', 'precision', 'recall', 'f1', 'fix_ok', 'fix_n'})

    def test_splits_partition_the_scored_defects(self):
        dev, holdout = scorer.run_defects(split='dev'), scorer.run_defects(split='holdout')
        total = sum(r['tp'] + r['fn'] for r in self.results['by_check'].values())
        parts = sum(r['tp'] + r['fn'] for res in (dev, holdout) for r in res['by_check'].values())
        self.assertEqual(parts, total)

    def test_loading_the_lesson_stores_causes_no_false_negatives(self):
        try:
            from seo_agents.shared.learnings.lesson_store import LessonStore
        except ImportError:
            self.skipTest('lesson_store not available')
        lessons = []
        for name in scorer.benchmark_names():
            lessons += LessonStore.load(scorer.BENCHMARK / name)
        with_lessons = scorer.run_defects(split='all', lessons=lessons)
        lost = {c: (r['fn'], with_lessons['by_check'].get(c, {}).get('fn')) for c, r in self.results['by_check'].items()
                if with_lessons['by_check'].get(c, {}).get('fn', r['fn'] + r['tp']) > r['fn']}
        self.assertEqual(lost, {})


if __name__ == '__main__':
    unittest.main()
