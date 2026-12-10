"""Synthetic research fixtures test gates; they do not certify any live website."""
import copy
import importlib.util
from pathlib import Path
import tempfile
import unittest

from tests import teardown_fixture
from tests.research_fixture import crawl_site, write_manifest
from tests.quality_fixture import approve_waiver, ensure_project

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('url_research_cli', HERE / 'cli.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class ReferenceResearchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.input = self.root / 'context/assets/moodboard/references/urls.json'
        self.output = self.root / 'context/design/reference-research.json'
        self.manifest = {'schema_version': 1, 'references': [{
            'id': 'sample', 'name': 'Synthetic source', 'url': 'https://example.com/',
            'kind': 'storefront', 'study_focus': 'Synthetic scope', 'priority': 'primary'}]}
        self.save_input()
        pages = []
        for kind, viewport in [(k, v) for k in ['home', 'collection', 'product'] for v in ['desktop', 'mobile']]:
            stem = 'reference-research/sample/' + kind + '-' + viewport
            pages.append({'page_type': kind, 'viewport': viewport,
                'width': 390 if viewport == 'mobile' else 1440, 'height': 900,
                'url': 'https://example.com/' + kind, 'final_url': 'https://example.com/' + kind,
                'retrieved_at': '2026-01-01T12:00:00Z',
                'html': self.artifact(stem + '.html', '<html>Synthetic page</html>'),
                'screenshot': self.artifact(stem + '.png', 'Synthetic screenshot, not a real capture'),
                'stylesheets': [], 'image_sources': [{'url': 'https://example.com/chair.jpg', 'role': 'product', 'alt': 'Synthetic chair'}], 'css_access': 'Synthetic fixture, no public CSS fetched',
                'observations': 'Synthetic page notes'})
        self.research = {'schema_version': 1, 'manifest_sha256': h.digest(self.input.read_bytes()),
            'references': [{'id': 'sample', 'url': 'https://example.com/', 'status': 'inspected',
                'pages': pages, 'observations': {topic: 'Synthetic observation' for topic in
                    ['layout', 'typography', 'colors', 'spacing', 'components', 'responsive', 'interactions', 'maintenance']},
                'intended_use': 'Synthetic intended adaptation', 'rights_status': 'reference_only',
                'provenance': 'Synthetic fixture, no real crawl'}],
            'design_system_sheet': self.artifact('reference-design-system.html', '<html>Synthetic study</html>')}
        self.save()
        write_manifest(self.root, [crawl_site(self.root, 'sample', 'https://example.com/')])

    def tearDown(self):
        self.temp.cleanup()

    def artifact(self, name, content):
        path = self.root / 'context/design' / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)
        return {'path': path.relative_to(self.root).as_posix(), 'sha256': h.digest(path.read_bytes())}

    def save_input(self):
        h.atomic_json(self.input, self.manifest)

    def save(self):
        h.atomic_json(self.output, self.research)

    def validate(self):
        return h.validate_reference_observations(self.root)

    def save_teardowns(self, pages=None):
        pages = teardown_fixture.page_entries(self.research) if pages is None else pages
        h.atomic_json(self.root / 'context/design/reference-observations.json', teardown_fixture.manifest(pages=pages))
        return pages

    def test_url_only_moodboard_passes_complete_research_without_input_images(self):
        self.save_teardowns()
        result = self.validate()
        self.assertEqual(result['images'], [])
        self.assertEqual(len(result['pages']), len(self.research['references'][0]['pages']))

    def test_crawled_storefront_pages_need_structured_teardowns(self):
        with self.assertRaisesRegex(h.HarnessError, 'manifest required.*crawled storefront page'):
            self.validate()
        pages = self.save_teardowns()
        self.save_teardowns(pages[1:])
        with self.assertRaisesRegex(h.HarnessError, 'page teardown coverage incomplete.*missing: sample/home/desktop'):
            self.validate()
        self.save_teardowns(pages + pages[:1])
        with self.assertRaisesRegex(h.HarnessError, 'duplicate reference page teardown'):
            self.validate()

    def test_page_teardown_bound_to_screenshot_hash_and_record(self):
        pages = teardown_fixture.page_entries(self.research)
        pages[0]['evidence']['sha256'] = '0' * 64
        self.save_teardowns(pages)
        with self.assertRaisesRegex(h.HarnessError, 'evidence hash'):
            self.validate()
        pages = teardown_fixture.page_entries(self.research)
        pages[0]['viewport'] = 'mobile'
        self.save_teardowns(pages)
        with self.assertRaisesRegex(h.HarnessError, 'does not match the research record'):
            self.validate()

    def test_page_teardown_quality_is_enforced(self):
        pages = teardown_fixture.page_entries(self.research)
        pages[2]['teardown']['carry_over'] = pages[2]['teardown']['carry_over'][:1]
        self.save_teardowns(pages)
        with self.assertRaisesRegex(h.HarnessError, 'carry_over'):
            self.validate()

    def test_url_only_input_cannot_bypass_research(self):
        self.output.unlink()
        with self.assertRaisesRegex(h.HarnessError, 'research required'):
            self.validate()

    def test_changed_input_invalidates_research(self):
        self.manifest['references'][0]['study_focus'] = 'Changed scope'
        self.save_input()
        with self.assertRaisesRegex(h.HarnessError, 'manifest hash mismatch'):
            self.validate()

    def test_missing_duplicate_stale_and_mismatched_url_entries_fail(self):
        original = copy.deepcopy(self.research)
        for entries in [[], original['references'] * 2,
                [{**original['references'][0], 'id': 'stale'}],
                [{**original['references'][0], 'url': 'https://other.example/'}]]:
            with self.subTest(entries=entries):
                self.research = {**original, 'references': entries}
                self.save()
                with self.assertRaisesRegex(h.HarnessError, 'coverage mismatch|URL mismatch'):
                    self.validate()

    def test_missing_mobile_or_product_capture_fails(self):
        original = copy.deepcopy(self.research['references'][0]['pages'])
        for missing in [('home', 'mobile'), ('product', 'desktop'), ('collection', 'mobile'), ('product', 'mobile')]:
            self.research['references'][0]['pages'] = [p for p in original if (p['page_type'], p['viewport']) != missing]
            self.save()
            with self.assertRaisesRegex(h.HarnessError, 'page/viewport coverage'):
                self.validate()

    def test_screenshot_required_for_storefront(self):
        del self.research['references'][0]['pages'][0]['screenshot']
        self.save()
        with self.assertRaisesRegex(h.HarnessError, 'rendered screenshot'):
            self.validate()

    def test_tampered_page_and_sheet_fail_hash_check(self):
        for record in [self.research['references'][0]['pages'][0]['html'], self.research['design_system_sheet']]:
            original = record['sha256']
            record['sha256'] = '0' * 64
            self.save()
            with self.assertRaisesRegex(h.HarnessError, 'artifact hash mismatch'):
                self.validate()
            record['sha256'] = original

    def test_artifact_outside_design_or_through_symlink_fails(self):
        record = self.research['design_system_sheet']
        outside = self.root / 'outside.html'
        outside.write_text('Synthetic external file')
        for relative in ['outside.html', 'context/design/../../outside.html']:
            self.research['design_system_sheet'] = {'path': relative, 'sha256': h.digest(outside.read_bytes())}
            self.save()
            with self.assertRaisesRegex(h.HarnessError, 'escapes design'):
                self.validate()
        link = self.root / 'context/design/link.html'
        link.symlink_to(self.root / record['path'])
        self.research['design_system_sheet'] = {**record, 'path': 'context/design/link.html'}
        self.save()
        with self.assertRaisesRegex(h.HarnessError, 'exact relative path'):
            self.validate()

    def test_blocked_sources_need_attempt_proof_and_stay_blocked(self):
        entry = self.research['references'][0]
        entry.update(status='blocked', pages=[], blocker='Synthetic access denied')
        self.save()
        with self.assertRaisesRegex(h.HarnessError, 'reason and attempt evidence'):
            self.validate()
        entry['attempt_evidence'] = self.artifact('reference-research/sample/attempt.txt', 'Synthetic HTTP 403')
        self.save()
        write_manifest(self.root, [crawl_site(self.root, 'sample', 'https://example.com/', outcome='blocked')])
        with self.assertRaisesRegex(h.HarnessError, 'research blocked.*waiver.*sample'):
            self.validate()
        # An agent cannot waive its own failed capture: a typed entry or hand-written record is refused.
        self.waive({'site_id': 'sample', 'reason': 'Synthetic 403 after headed retry'})
        with self.assertRaisesRegex(h.HarnessError, 'not approved; stop and ask the owner'):
            self.validate()
        typed = {'schema_version': 1, 'client_id': 'pilot', 'recorded_at': '2026-01-01T00:00:00+00:00', 'actor_kind': 'human', 'reviewer': 'agent@example.invalid', 'status': 'approved', 'subject_hashes': []}
        ensure_project(self.root); path = self.root / 'context/evidence/research/typed.json'; h.atomic_json(path, typed)
        self.waive({'site_id': 'sample', 'reason': 'Synthetic 403 after headed retry', 'approval': {'path': 'context/evidence/research/typed.json', 'sha256': h.digest(path.read_bytes())}})
        with self.assertRaisesRegex(h.HarnessError, 'predates approvals.json'):
            self.validate()
        self.waive({'site_id': 'sample', 'reason': 'Synthetic 403 after headed retry'}, approve=True)
        self.validate()

    def test_blocked_storefront_needs_crawler_attempts(self):
        entry = self.research['references'][0]
        entry.update(status='blocked', pages=[], blocker='Synthetic access denied',
                     attempt_evidence=self.artifact('reference-research/sample/attempt.txt', 'Synthetic HTTP 403'))
        self.save()
        (self.root / 'context/design/reference-research/crawl-manifest.json').unlink()
        with self.assertRaisesRegex(h.HarnessError, 'crawler attempts'):
            self.validate()

    def waive(self, *waivers, approve=False):
        h.atomic_json(self.root / 'context/research/waivers.json', {'schema_version': 1, 'waivers': list(waivers)})
        if approve:
            for site in sorted({w['site_id'] for w in waivers}): approve_waiver(h, self.root, site)

    def test_storefront_requires_crawler_output(self):
        (self.root / 'context/design/reference-research/crawl-manifest.json').unlink()
        with self.assertRaisesRegex(h.HarnessError, 'no crawler output'):
            self.validate()

    def test_every_discovered_page_type_needs_both_widths(self):
        site = crawl_site(self.root, 'sample', 'https://example.com/', types=('home', 'collection', 'product', 'cart', 'about'))
        site['pages'] = [p for p in site['pages'] if (p['page_type'], p['viewport']) != ('cart', 'mobile')]
        write_manifest(self.root, [site])
        with self.assertRaisesRegex(h.HarnessError, 'missing required captures: cart@mobile'):
            self.validate()
        write_manifest(self.root, [crawl_site(self.root, 'sample', 'https://example.com/', types=('home', 'collection', 'product', 'cart', 'about'))])
        with self.assertRaisesRegex(h.HarnessError, 'page/viewport coverage.*about@desktop.*cart@mobile'):
            self.validate()
        self.waive({'site_id': 'sample', 'page_types': ['cart', 'about'], 'reason': 'Synthetic: cart needs login'}, approve=True)
        self.save_teardowns()
        self.validate()

    def test_core_types_required_even_when_not_discovered(self):
        site = crawl_site(self.root, 'sample', 'https://example.com/', types=('home',))
        write_manifest(self.root, [site])
        with self.assertRaisesRegex(h.HarnessError, 'collection@desktop'):
            self.validate()

    def test_capture_widths_must_be_390_and_1440(self):
        page = self.research['references'][0]['pages'][1]
        self.assertEqual(page['viewport'], 'mobile')
        page['width'] = 375
        self.save()
        with self.assertRaisesRegex(h.HarnessError, 'page/viewport coverage.*home@mobile'):
            self.validate()
        site = crawl_site(self.root, 'sample', 'https://example.com/')
        site['pages'][0]['width'] = 1280
        write_manifest(self.root, [site])
        with self.assertRaisesRegex(h.HarnessError, r'must use \d+ px'):
            self.validate()

    def test_tampered_crawl_capture_fails(self):
        target = self.root / 'context/design/reference-research/sample/crawl/home-390.png'
        target.write_bytes(b'tampered')
        with self.assertRaisesRegex(h.HarnessError, 'crawl artifact hash mismatch'):
            self.validate()

    def test_benchmark_needs_article_html_without_shopping_pages(self):
        self.manifest['references'][0]['kind'] = 'benchmark'
        self.save_input()
        self.research['manifest_sha256'] = h.digest(self.input.read_bytes())
        page = self.research['references'][0]['pages'][0]
        page['page_type'] = 'article'
        del page['screenshot']
        self.research['references'][0]['pages'] = [page]
        self.save()
        self.validate()

    def test_invalid_dates_fail(self):
        page = self.research['references'][0]['pages'][0]
        for date in ['not a date', '2026-01-01T12:00:00', '2999-01-01T00:00:00Z']:
            page['retrieved_at'] = date
            self.save()
            with self.assertRaisesRegex(h.HarnessError, 'timestamp'):
                self.validate()

    def test_private_urls_credentials_and_duplicate_inputs_fail(self):
        for url in ['file:///tmp/example', 'http://localhost/', 'http://127.0.0.1/',
                'http://10.0.0.1/', 'https://user:password@example.com/']:
            self.manifest['references'][0]['url'] = url
            self.save_input()
            with self.assertRaises(h.HarnessError):
                self.validate()
        self.manifest['references'][0]['url'] = 'https://example.com/'
        self.manifest['references'] *= 2
        self.save_input()
        with self.assertRaisesRegex(h.HarnessError, 'duplicate reference'):
            self.validate()

    def test_invalid_image_source_url_fails(self):
        self.research['references'][0]['pages'][0]['image_sources'][0]['url'] = 'file:///private/image.jpg'
        self.save()
        with self.assertRaises(h.HarnessError):
            self.validate()

    def test_removed_input_cannot_leave_stale_research(self):
        self.input.unlink()
        with self.assertRaisesRegex(h.HarnessError, 'URL manifest missing'):
            self.validate()

    def test_empty_input_is_backward_compatible(self):
        self.manifest['references'] = []
        self.save_input()
        self.output.unlink()
        self.validate()


if __name__ == '__main__':
    unittest.main()
