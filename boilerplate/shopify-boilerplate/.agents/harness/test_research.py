"""Synthetic ecom-research fixtures test the gate; they never certify real company or competitor research."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from tests.research_fixture import competitor, crawl_site, seed_research, write_manifest
from tests.quality_fixture import approve_waiver

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('research_cli', HERE / 'cli.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)

# Mirrors the client onboarding export format: guidance, placeholder example, then the answer.
ONBOARDING = """# Onboarding

### P07.1 — Where can we see your business today?

**Guidance:**

> Paste full links to your store, social handles, marketplace pages, or review profiles.

**Example / placeholder:**

> Instagram — https://www.instagram.com/yourbrand/

**Answer:**

> • https://www.instagram.com/synthetic-shop/

### P09.1 — Who do customers compare you with?

**Guidance:**

> Share up to three competitor names or links.

**Answer:**

> • https://named-rival.example.net/

### P10.1 — Which brand and content materials do you have?

**Answer:**

> Brand guide: Needs help
> Logo: Ready
"""


class ResearchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        seed_research(self.root)
        self.research = self.root / 'context/research'

    def tearDown(self):
        self.temp.cleanup()

    def validate(self):
        return h.validate_research(self.root)

    def competitors(self):
        return json.loads((self.research / 'competitors.json').read_text())

    def save_competitors(self, data):
        h.atomic_json(self.research / 'competitors.json', data)

    def edit(self, name, old, new):
        path = self.research / name
        text = path.read_text()
        self.assertIn(old, text)
        path.write_text(text.replace(old, new))

    def add_competitor(self, entry):
        data = self.competitors()
        data['competitors'].append(entry)
        self.save_competitors(data)
        write_manifest(self.root, [crawl_site(self.root, entry['id'], entry['url'], 'competitor', tuple(entry['page_types_captured']))])

    def test_complete_research_passes_and_requires_brand_sprint_without_brand_assets(self):
        result = self.validate()
        self.assertEqual(result['competitors'], {'direct': 5, 'aspirational': 3})
        self.assertTrue(result['brand_sprint_required'])

    def test_missing_outputs_fail(self):
        for name in ['company.md', 'competitors.json', 'category-conventions.md']:
            with self.subTest(name=name):
                path = self.research / name
                saved = path.read_bytes()
                path.unlink()
                with self.assertRaisesRegex(h.HarnessError, 'run ecom-research'):
                    self.validate()
                path.write_bytes(saved)

    def test_company_needs_sections_and_dated_sources(self):
        self.edit('company.md', '## Socials', '## Other notes')
        with self.assertRaisesRegex(h.HarnessError, 'missing section: socials'):
            self.validate()
        self.edit('company.md', '## Other notes', '## Socials')
        self.edit('company.md', 'https://market.example.com/shop accessed 2026-01-01', 'https://market.example.com/shop')
        with self.assertRaisesRegex(h.HarnessError, 'access dates'):
            self.validate()
        self.edit('company.md', 'https://market.example.com/shop', 'https://market.example.com/shop accessed 2999-01-01')
        with self.assertRaisesRegex(h.HarnessError, 'future'):
            self.validate()

    def test_competitor_counts(self):
        data = self.competitors()
        for tier, keep in [('direct', 4), ('aspirational', 2)]:
            with self.subTest(tier=tier):
                trimmed = [c for c in data['competitors'] if c['tier'] != tier] + [c for c in data['competitors'] if c['tier'] == tier][:keep]
                self.save_competitors({**data, 'competitors': trimmed})
                with self.assertRaisesRegex(h.HarnessError, 'competitor research|too few items'):
                    self.validate()
        self.save_competitors(data)
        self.validate()

    def test_intake_named_competitor_and_company_links_are_mandatory(self):
        intake = self.root / 'context/intake/onboarding.md'
        intake.parent.mkdir(parents=True)
        intake.write_text(ONBOARDING)
        with self.assertRaisesRegex(h.HarnessError, 'company link from intake: https://www.instagram.com/synthetic-shop'):
            self.validate()
        self.edit('company.md', '## Socials', '## Socials\n- https://www.instagram.com/synthetic-shop/ accessed 2026-01-01')
        with self.assertRaisesRegex(h.HarnessError, 'named in intake.*named-rival.example.net'):
            self.validate()
        self.add_competitor(competitor(9, 'direct', source='research', url='https://www.named-rival.example.net/', name='NamedRival'))
        with self.assertRaisesRegex(h.HarnessError, 'source "intake"'):
            self.validate()
        data = self.competitors()
        data['competitors'][-1]['source'] = 'intake'
        self.save_competitors(data)
        self.assertIn('named-rival.example.net', self.validate()['intake_competitors'])

    def intake(self, text):
        path = self.root / 'context/intake/notes.md'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        return self.research_lib().intake_links(self.root, h.read_json)

    def research_lib(self):
        spec = importlib.util.spec_from_file_location('research_lib_for_test', HERE / 'research.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module

    def test_competitor_mention_is_scoped_to_its_paragraph(self):
        links = self.intake('Our store is https://client-shop.example.io/ and we sell on https://partner.example.io/.\n\n'
                            'Our competitors are serious about price.\n\n'
                            'Press coverage: https://news.example.io/story\n')
        self.assertEqual(links['competitor_urls'], [])
        links = self.intake('Notes from the call.\n\nMain competitors:\n\n- https://rival-a.example.io/\n- https://rival-b.example.io/\n\n'
                            'We also like https://inspiration.example.io/ for tone.\n')
        self.assertEqual(sorted(links['competitor_urls']), ['https://rival-a.example.io/', 'https://rival-b.example.io/'])

    def test_answer_block_scope_and_own_domains_are_excluded(self):
        links = self.intake('### Who do customers compare you with?\n\n**Example:**\n\n> https://sample-rival.example.io/\n\n'
                            '**Answer:**\n\n> https://rival-a.example.io/ and our own https://shop.client-brand.example.io/\n\n'
                            '### Links to your store\n\n**Answer:**\n\n> https://client-brand.example.io/\n')
        self.assertEqual(links['competitor_urls'], ['https://rival-a.example.io/'])
        self.assertIn('https://client-brand.example.io/', links['company_urls'])
        # The client's own site is never accepted as a competitor entry either.
        h.atomic_json(self.root / 'context/client-profile.json', {'company_links': ['https://direct1.example.com/']})
        (self.root / 'context/intake/notes.md').unlink()
        self.edit('company.md', '## Website', '## Website\n- https://direct1.example.com/ accessed 2026-01-01')
        with self.assertRaisesRegex(h.HarnessError, "client's own site.*direct-1"):
            self.validate()

    def test_social_and_marketplace_urls_are_keyed_by_host_and_first_segment(self):
        lib = self.research_lib()
        self.assertEqual(lib.site_key('https://www.instagram.com/rival/reels'), 'instagram.com/rival')
        self.assertEqual(lib.site_key('https://www.amazon.in/stores/RivalCo/page/1'), 'amazon.in/stores/rivalco')
        self.assertEqual(lib.site_key('https://shop.rival.example.io/collections/all'), 'shop.rival.example.io')
        links = self.intake('### Links to your store, social handles\n\n**Answer:**\n\n> https://www.instagram.com/client-brand/\n\n'
                            '### Who do customers compare you with?\n\n**Answer:**\n\n'
                            '> https://www.instagram.com/rival-one/ https://www.instagram.com/rival-two/ https://www.instagram.com/client-brand/\n')
        self.assertEqual(links['competitor_urls'], ['https://www.instagram.com/rival-one/', 'https://www.instagram.com/rival-two/'])
        # Two competitors on one marketplace host are distinct sites, not duplicates.
        (self.root / 'context/intake/notes.md').unlink()
        self.add_competitor(competitor(9, 'direct', url='https://www.instagram.com/rival-one/', name='RivalOne'))
        self.add_competitor(competitor(10, 'direct', url='https://www.instagram.com/rival-two/', name='RivalTwo'))
        self.validate()

    def test_client_profile_competitor_names_are_mandatory(self):
        h.atomic_json(self.root / 'context/client-profile.json', {'competitors': [{'name': 'Corner Store Rival'}]})
        with self.assertRaisesRegex(h.HarnessError, 'Corner Store Rival'):
            self.validate()
        self.add_competitor(competitor(9, 'direct', source='intake', url='https://corner.example.org/', name='Corner Store Rival'))
        self.validate()

    def test_competitor_needs_crawler_capture_or_human_waiver(self):
        target = self.competitors()['competitors'][0]
        manifest = self.root / 'context/design/reference-research/crawl-manifest.json'
        data = json.loads(manifest.read_text())
        data['sites'] = [s for s in data['sites'] if s['id'] != target['id']]
        h.atomic_json(manifest, data)
        with self.assertRaisesRegex(h.HarnessError, 'no crawler output.*' + target['id']):
            self.validate()
        write_manifest(self.root, [crawl_site(self.root, target['id'], target['url'], 'competitor', outcome='blocked')])
        with self.assertRaisesRegex(h.HarnessError, 'not captured.*--headed'):
            self.validate()
        h.atomic_json(self.research / 'waivers.json', {'schema_version': 1, 'waivers': [
            {'site_id': target['id'], 'reason': 'Synthetic: 403 in headless and headed Chrome'}]})
        # A typed waiver is not a decision: the owner must approve it in approvals.json.
        with self.assertRaisesRegex(h.HarnessError, 'not approved; stop and ask the owner'):
            self.validate()
        approve_waiver(h, self.root, target['id'])
        with self.assertRaisesRegex(h.HarnessError, 'page_types_captured must match'):
            self.validate()
        competitors = self.competitors()
        competitors['competitors'][0]['page_types_captured'] = []
        self.save_competitors(competitors)
        self.validate()
        # Widening the waiver after approval breaks it: its subject is the entry's hash.
        waivers = json.loads((self.research / 'waivers.json').read_text())
        waivers['waivers'][0]['reason'] = 'Synthetic: agent rewrote the reason after approval'
        h.atomic_json(self.research / 'waivers.json', waivers)
        with self.assertRaisesRegex(h.HarnessError, 'lacks a valid owner approval.*does not cover'):
            self.validate()

    def test_waiver_subjects_lists_the_owner_gate(self):
        h.atomic_json(self.research / 'waivers.json', {'schema_version': 1, 'waivers': [{'site_id': 'direct-1', 'page_types': ['cart'], 'reason': 'Synthetic: cart needs login'}]})
        rows = h.waiver_subjects(self.root)
        self.assertEqual(len(rows), 1); self.assertFalse(rows[0]['approved']); self.assertEqual(len(rows[0]['subject']), 64)
        self.assertEqual('approvals.json research_waivers.direct-1', rows[0]['gate'])

    def test_old_signed_waiver_migrates_into_approvals_json(self):
        from tests.quality_fixture import ensure_project; ensure_project(self.root)
        h.atomic_json(self.research / 'waivers.json', {'schema_version': 1, 'waivers': [{'site_id': 'direct-1', 'reason': 'Synthetic: 403'}]})
        subject = h.waiver_subjects(self.root)[0]['subject']
        h.atomic_json(self.root / 'context/evidence/research/waiver-direct-1.json', {'schema_version': 1, 'client_id': 'x', 'recorded_at': h.now(), 'actor_kind': 'human',
            'reviewer': 'owner', 'status': 'approved', 'subject_hashes': [subject], 'method': 'ssh-signature', 'namespace': 'agency-approval'})
        row = next(r for r in h.approvals(self.root, sync=True)['gates'] if r['gate'] == 'research_waivers.direct-1')
        self.assertEqual(row['state'], 'approved')
        self.assertIs(h.read_json(self.root / 'approvals.json')['research_waivers']['direct-1'], True)
        self.assertEqual(h.read_json(self.root / 'context/evidence/research/waiver-direct-1.json')['method'], 'approvals-json')

    def test_page_types_must_match_captures(self):
        data = self.competitors()
        data['competitors'][0]['page_types_captured'] = ['home', 'collection', 'product', 'cart']
        self.save_competitors(data)
        with self.assertRaisesRegex(h.HarnessError, 'page_types_captured must match'):
            self.validate()

    def test_category_conventions_need_every_page_type_and_named_competitors(self):
        self.edit('category-conventions.md', '## Cart', '## Checkout notes')
        with self.assertRaisesRegex(h.HarnessError, 'missing section: cart'):
            self.validate()
        self.edit('category-conventions.md', '## Checkout notes', '## Cart')
        names = [c['name'] for c in self.competitors()['competitors'][:2]]
        path = self.research / 'category-conventions.md'
        path.write_text(path.read_text().replace(' and ' + names[1], '', 1))
        with self.assertRaisesRegex(h.HarnessError, 'conventions for home must cite'):
            self.validate()

    def test_brand_sprint_trigger_and_content(self):
        sprint = self.research / 'brand-sprint.md'
        original = sprint.read_text()
        sprint.unlink()
        with self.assertRaisesRegex(h.HarnessError, 'brand-sprint.md instead of defaulting to neutral'):
            self.validate()
        # Brand assets supplied and no intake gap: no sprint needed.
        asset = self.root / 'context/assets/brand/logo.svg'
        asset.parent.mkdir(parents=True)
        asset.write_text('<svg/>')
        self.assertFalse(self.validate()['brand_sprint_required'])
        # "Needs help" in intake triggers it again even with assets.
        intake = self.root / 'context/intake/onboarding.md'
        intake.parent.mkdir(parents=True)
        intake.write_text('### Brand materials\n**Answer:**\n> Brand guide: Needs help\n')
        with self.assertRaisesRegex(h.HarnessError, 'Brand guide: Needs help'):
            self.validate()
        for bad, message in [(original.replace('#778899', ''), '3 explicit hex'),
                             (original + '\nWe will stay neutral until the client decides.\n', 'not stay neutral'),
                             (original.replace('Status: proposed', ''), 'Status: proposed'),
                             (original.replace('## Motif', '## Notes'), 'missing section: motif')]:
            with self.subTest(message=message):
                sprint.write_text(bad)
                with self.assertRaisesRegex(h.HarnessError, message):
                    self.validate()
        sprint.write_text(original)
        self.validate()

    def test_research_gates_design_stage_and_has_cli_command(self):
        root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, root)
        for path in h.design_outputs(root, 'design'):
            target = root / 'context' / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text('{}')
        with self.assertRaisesRegex(h.HarnessError, '^research: company research missing'):
            h.validate_stage_outputs(root, 'design')
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(h.main(['--root', str(root), 'validate-research']), 1)
        with contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(h.main(['--root', str(self.root), 'validate-research']), 0)
        self.assertEqual(json.loads(out.getvalue())['outcome'], 'passed')

    def test_research_changes_invalidate_design_inputs(self):
        before = h.input_domains(self.root)
        self.edit('company.md', 'Synthetic company research', 'Revised synthetic company research')
        after = h.input_domains(self.root)
        self.assertEqual([k for k in after if after[k] != before.get(k)], ['research'])

    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_crawler_pure_functions(self):
        result = subprocess.run(['node', '--test', str(HERE / 'crawl/lib.test.mjs')], capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0, result.stdout[-2000:] + result.stderr[-2000:])

    @unittest.skipUnless(shutil.which('node'), 'node not installed')
    def test_crawler_without_playwright_fails_with_install_hint(self):
        root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, root)
        h.atomic_json(root / 'context/assets/moodboard/references/urls.json', {'schema_version': 1, 'references': [
            {'id': 'sample', 'name': 'Synthetic', 'url': 'https://example.com/', 'kind': 'storefront', 'study_focus': 'x', 'priority': 'primary'}]})
        dry = subprocess.run(['node', str(HERE / 'crawl/crawl-references.mjs'), '--root', str(root), '--dry-run'], capture_output=True, text=True, timeout=60)
        self.assertEqual(dry.returncode, 0, dry.stderr)
        self.assertEqual(json.loads(dry.stdout)['sites'][0]['id'], 'sample')
        # Copy the crawler outside any node_modules tree so Playwright cannot resolve.
        isolated = root / 'crawler'
        shutil.copytree(HERE / 'crawl', isolated)
        run = subprocess.run(['node', str(isolated / 'crawl-references.mjs'), '--root', str(root)], capture_output=True, text=True, timeout=60)
        self.assertEqual(run.returncode, 2, run.stderr)
        self.assertIn('bun add -d playwright', run.stderr)


if __name__ == '__main__':
    unittest.main()
