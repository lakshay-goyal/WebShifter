"""Harness-provider keyword research: pending model tasks stop downstream work (fix 3), the business profile accepts a
client-config brand or "unbranded" (fix 6), and the profile packet carries catalog evidence from the client repo (fix 9)."""

from __future__ import annotations

import json
from pathlib import Path
import tempfile
import unittest

from seo_agents.external_service_clients.llm_providers.harness_task_protocol import PendingLlmTask
from seo_agents.keyword_research.client_repo_facts import CLIENT_FACTS_MAX_CHARS, client_repo_facts
from seo_agents.keyword_research.keyword_candidate_generation.business_profile_validation import (
    UNBRANDED, validate_business_profile)
from seo_agents.keyword_research.keyword_domain_models import KeywordKind
from tests.test_keyword_workflow import HOME, FakeToolkit, ScriptedGenerator, cand, run

PROFILE_ANSWER = {'site_type': 'ecommerce', 'offering': 'Office chairs made to order', 'seed_topics': ['office chairs']}


class PendingProfileGenerator(ScriptedGenerator):
    def profile_business(self, site_packet, market):
        raise PendingLlmTask('profile-task')


class PendingIdeationGenerator(ScriptedGenerator):
    def generate(self, page, business, **kw):
        self.calls.append({'iteration': kw['iteration']})
        raise PendingLlmTask(f'ideation-{kw["iteration"]}')


class CountingToolkit(FakeToolkit):
    def __init__(self, **kw):
        super().__init__(**kw)
        self.competitor_calls = 0

    def competitor_urls(self, *args, **kw):
        self.competitor_calls += 1
        return super().competitor_urls(*args, **kw)


class PendingHarnessTaskTests(unittest.TestCase):
    def test_pending_business_profile_stops_before_ideation_and_competitor_discovery(self):
        generator = PendingProfileGenerator(default=lambda i: [cand('never generated keyword')])
        toolkit = CountingToolkit(competitor=False)
        with tempfile.TemporaryDirectory() as out:
            state = run(generator, toolkit=toolkit, out=out)
        self.assertEqual(generator.calls, [])        # no ideation task built on the fallback profile
        self.assertEqual(toolkit.competitor_calls, 0)
        self.assertEqual(state['business_pending'], 'profile-task')
        result = state['page_results'][HOME]
        self.assertEqual((result['status'], result['stop_reason']), ('pending', 'business_profile_pending'))
        self.assertTrue(any('pending' in w for w in state['warnings']))

    def test_pending_ideation_iteration_is_not_followed_by_the_next_iteration(self):
        generator = PendingIdeationGenerator()
        with tempfile.TemporaryDirectory() as out:
            state = run(generator, out=out)
        self.assertEqual(generator.calls, [{'iteration': 1}])
        result = state['page_results'][HOME]
        self.assertEqual((result['status'], result['stop_reason'], result['iterations']), ('pending', 'harness_pending', 1))

    def test_answered_ideation_still_loops(self):
        generator = ScriptedGenerator({1: [cand('software engineer portfolio', KeywordKind.PRIMARY)],
                                       2: [cand('react developer portfolio site')]})
        toolkit = CountingToolkit(competitor=False)
        with tempfile.TemporaryDirectory() as out:
            state = run(generator, toolkit=toolkit, out=out)
        self.assertGreaterEqual(len(generator.calls), 2)
        self.assertGreater(toolkit.competitor_calls, 0)
        self.assertNotEqual(state['page_results'][HOME]['stop_reason'], 'harness_pending')


class BusinessProfileBrandTests(unittest.TestCase):
    def test_unbranded_is_accepted(self):
        profile = validate_business_profile({**PROFILE_ANSWER, 'brand': 'Unbranded'}, {'pages': []})
        self.assertEqual(profile.brand, UNBRANDED)

    def test_empty_brand_defaults_to_client_config_brand(self):
        packet = {'brand_candidates': ['Heeman'], 'client_facts': {'brand_names': ['Heeman']}}
        self.assertEqual(validate_business_profile({**PROFILE_ANSWER, 'brand': ''}, packet).brand, 'Heeman')

    def test_empty_brand_with_no_brand_evidence_is_unbranded(self):
        self.assertEqual(validate_business_profile(dict(PROFILE_ANSWER), {'brand_candidates': []}).brand, UNBRANDED)

    def test_empty_brand_with_crawl_candidates_still_asks_for_one(self):
        with self.assertRaisesRegex(ValueError, 'brand'):
            validate_business_profile(dict(PROFILE_ANSWER), {'brand_candidates': ['Acme']})


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


class ClientRepoFactsTests(unittest.TestCase):
    def make_client(self, root, products=40):
        write_json(root / 'context' / 'client-profile.json',
                   {'brand': 'Heeman', 'genre': 'office and home seating (chairs)', 'audience': ['corporate buyers']})
        write_json(root / 'agency.config.json', {'name': 'heeman-wordpress', 'site': {'title': 'Heeman'}})
        write_json(root / 'context' / 'catalog' / 'normalized.json', {'products': [
            {'title': f'HF-{i:03d} {"Mesh Ergonomic" if i % 2 else "Executive"} Office Chair ' + 'x' * 200,
             'categories': ['mesh-chairs' if i % 2 else 'executive-chairs']} for i in range(products)]})
        (root / 'context' / 'seo').mkdir(parents=True, exist_ok=True)
        return root / 'context' / 'seo'

    def test_facts_from_config_and_catalog_are_bounded(self):
        with tempfile.TemporaryDirectory() as tmp:
            facts = client_repo_facts(self.make_client(Path(tmp), products=500))
        self.assertEqual(facts['brand_names'], ['Heeman'])   # deduplicated, npm/agency slug `name` ignored
        labels = [c['label'] for c in facts['catalog']['categories']]
        self.assertEqual(sorted(labels), ['executive chairs', 'mesh chairs'])
        self.assertEqual(facts['catalog']['product_count'], 500)
        titles = facts['catalog']['product_titles']
        self.assertTrue(any('Mesh' in t for t in titles[:2]) and any('Executive' in t for t in titles[:2]))
        self.assertLessEqual(len(json.dumps(facts, ensure_ascii=False)), CLIENT_FACTS_MAX_CHARS)

    def test_no_client_checkout_gives_no_facts(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(client_repo_facts(Path(tmp) / 'seo'), {})

    def test_profile_packet_offers_config_brand_and_catalog(self):
        from seo_agents.keyword_research.page_brief_selector import site_packet
        from types import SimpleNamespace
        with tempfile.TemporaryDirectory() as tmp:
            reports = SimpleNamespace(root=self.make_client(Path(tmp)), exploration={}, repo_context={})
            packet = site_packet(reports, {'p': {'brand_candidates': ['Home']}}, {}, 'https://example.test')
        self.assertEqual(packet['brand_candidates'][:2], ['Heeman', 'Home'])
        self.assertIn('chairs', json.dumps(packet['client_facts']))
        # The config brand is in the packet, so the validator accepts it as grounded.
        self.assertEqual(validate_business_profile({**PROFILE_ANSWER, 'brand': 'Heeman'}, packet).brand, 'Heeman')


if __name__ == '__main__':
    unittest.main()
