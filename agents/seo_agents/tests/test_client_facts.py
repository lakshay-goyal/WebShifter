"""Client facts: template placeholders in titles (Hydrogen 'Home · {shop.name}') and the keyword market (country +
language) derived from the client's repository files instead of the US / en default."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from page_context_fixtures import page_context, page_record

from seo_agents.keyword_research.keyword_research_settings import market_from
from seo_agents.keyword_research.page_brief_selector import brief_from_context, seed_queries
from seo_agents.seo_optimization.on_page_seo_checks.head_hygiene_check import HeadHygieneCheck
from seo_agents.shared.exploration_contract.client_facts import (client_brand_name, client_market, client_root_for,
                                                                 resolve_page_placeholders, resolve_template_text)


def write(root, rel, data):
    path = Path(root) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


class TemplatePlaceholderTest(unittest.TestCase):
    def test_placeholder_forms_resolve_from_brand(self):
        for template in ('Home · {shop.name}', 'Home · ${shop.name}', 'Home · {{ shop.name }}', 'Home · {site.name}'):
            self.assertEqual(resolve_template_text(template, 'Heeman'), ('Home · Heeman', []), template)
        self.assertEqual(resolve_template_text('Home · {shop.name}', None), ('Home · {shop.name}', ['shop.name']))
        self.assertEqual(resolve_template_text('Plain title', None), ('Plain title', []))

    def test_brand_comes_from_client_profile_and_fills_the_page_record(self):
        with tempfile.TemporaryDirectory() as tmp:
            write(tmp, 'context/client-profile.json', {'display_name': 'Heeman', 'brand_names': ['Heeman']})
            (Path(tmp) / 'context' / 'seo').mkdir(parents=True)
            root = client_root_for(Path(tmp) / 'context' / 'seo')
            self.assertEqual(root, Path(tmp).resolve())
            brand = client_brand_name(root)
        self.assertEqual(brand, 'Heeman')
        page = {'head': {'title': {'value': 'Home · {shop.name}'}, 'description': {'value': 'Shop {shop.name} chairs.'}}}
        self.assertEqual(resolve_page_placeholders(page, brand), 2)
        self.assertEqual(page['head']['title']['value'], 'Home · Heeman')
        self.assertEqual(page['head']['title']['template_value'], 'Home · {shop.name}')
        self.assertNotIn('unresolved_placeholders', page['head']['title'])

    def test_unresolved_placeholder_is_flagged(self):
        page = {'head': {'title': {'value': 'Home · {shop.name}'}}}
        resolve_page_placeholders(page, None)
        self.assertEqual(page['head']['title']['unresolved_placeholders'], ['shop.name'])

    def test_unresolved_title_never_becomes_a_keyword_seed(self):
        ctx = page_context(page_record('/', title='Home · {shop.name}', description='Browse all {shop.name} collections.'))
        brief = brief_from_context(ctx)
        self.assertIsNone(brief.title)
        self.assertIsNone(brief.description)
        self.assertFalse([s for s in seed_queries(brief) if 'shop.name' in s or 'home' == s])

    def test_onpage_flags_literal_placeholder_in_title_and_description(self):
        page = page_record('/', title='Home · {shop.name}', description='Browse all {shop.name} collections.')
        result = HeadHygieneCheck().run(page_context(page, site_items_owner=True), {}, None)
        found = {a['topic']: a for a in result['advice']}
        self.assertIn('head.title_template_placeholder', found)
        self.assertIn('head.description_template_placeholder', found)
        self.assertIn('renders a literal placeholder', json.dumps(found['head.title_template_placeholder'], ensure_ascii=False))

    def test_resolved_title_is_not_flagged(self):
        page = page_record('/', title='Home · Heeman office chairs', description='Ergonomic office chairs from Heeman.')
        result = HeadHygieneCheck().run(page_context(page, site_items_owner=True), {}, None)
        self.assertFalse({'head.title_template_placeholder', 'head.description_template_placeholder'}
                         & {a['topic'] for a in result['advice']})


class ClientMarketTest(unittest.TestCase):
    def test_currency_in_client_profile_gives_india(self):
        with tempfile.TemporaryDirectory() as tmp:
            write(tmp, 'context/client-profile.json', {'markets': {'currency': 'INR', 'languages': {'launch': ['en']}}})
            market = market_from(client_root=tmp, environment={})
        self.assertEqual((market.country, market.location_code, market.language_code), ('IN', 2356, 'en'))
        self.assertIn('context/client-profile.json:markets.currency', market.market_source)

    def test_explicit_country_beats_currency_and_agency_config_is_read(self):
        with tempfile.TemporaryDirectory() as tmp:
            write(tmp, 'agency.config.json', {'site': {'locale': 'en_US'},
                                              'settings': {'woocommerce': {'country': 'GB', 'currency': 'INR'}}})
            facts = client_market(tmp)
        self.assertEqual((facts['country'], facts['country_source']), ('GB', 'agency.config.json:settings.woocommerce.country'))

    def test_html_lang_region_then_us_default(self):
        self.assertEqual(client_market(None, html_lang='en-IN')['country'], 'IN')
        market = market_from(environment={})
        self.assertEqual((market.country, market.location_code, market.language_code), ('US', 2840, 'en'))
        self.assertEqual(market.market_source, 'country=default; language=default')

    def test_cli_and_env_override_client_facts(self):
        with tempfile.TemporaryDirectory() as tmp:
            write(tmp, 'context/client-profile.json', {'markets': {'currency': 'INR'}})
            self.assertEqual(market_from('US', client_root=tmp, environment={}).country, 'US')
            self.assertEqual(market_from(client_root=tmp, environment={'SEO_KEYWORD_COUNTRY': 'CA'}).country, 'CA')


if __name__ == '__main__':
    unittest.main()
