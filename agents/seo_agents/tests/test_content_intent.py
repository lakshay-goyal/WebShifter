"""C6 owner extension: the page plan's `intent` block, intent-led content validation (no stuffing, no invented facts),
admin-owned product copy, the Hydrogen head binding and content refresh records across runs. The model is a scripted
fake behind the real ContentWriter (ValidatedSkillWriter repair loop); no network, no credentials."""

from __future__ import annotations

import json
from pathlib import Path
import tempfile
import unittest

from page_context_fixtures import head_field, intent_result, page_context, page_record
from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.change_proposals.change_record_v2 import applier_for, change_record_v2
from seo_agents.seo_optimization.change_proposals.platform_bindings.hydrogen_head import binding_edits, head_binding_changes
from seo_agents.seo_optimization.content_refresh import page_intent
from seo_agents.seo_optimization.content_refresh.refresh_record import (build_refresh_record, content_hash,
                                                                         write_content_refresh)
from seo_agents.seo_optimization.content_validation import intent_content_checks
from seo_agents.seo_optimization.content_validation.content_policy import CONTENT_STALE_AFTER_DAYS
from seo_agents.seo_optimization.llm_content_writer.content_writer import ContentWriter
from seo_agents.seo_optimization.on_page_seo_checks.page_plan_check import check_page_plan
from seo_agents.seo_optimization.seo_check_framework.page_context import HYPOTHESIS, RESEARCHED

ROUTE = 'apps/storefront/app/routes/product.tsx'
PRODUCT_TSX = '''import { getSelectedProductOptions } from "@shopify/hydrogen";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/product";

const PRODUCT_QUERY = `#graphql
  query Product($handle: String!) {
    product(handle: $handle) {
      id
      title
      description
      descriptionHtml
    }
  }
`;

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Product", shopName) },
    {
      name: "description",
      content: `Shop the ${shopName} product detail page.`,
    },
  ];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const data = await context.storefront.query(PRODUCT_QUERY, { variables: { handle: params.handle } });
  const productUrl = new URL(`/products/${data.product.handle}`, request.url).href;

  return {
    product: data.product,
    enquiryUrl: productUrl,
  };
}
'''
COPY = ('The Teak Serving Bowl is carved by hand from one block of solid teak wood. It measures 30 cm across and suits '
        'salads, fruit and bread on a dinner table. Wipe it clean with a damp cloth and oil it once a month.')
SUMMARY = ('The Teak Serving Bowl is carved from one block of solid teak wood and measures 30 cm across. It suits salads, '
           'fruit and bread on a dinner table, and it stays in good shape when you wipe it with a damp cloth and oil it '
           'once a month.')
GOOD_PLAN = {'title': 'Teak Serving Bowl, Carved From Solid Teak Wood',
             'description': 'A teak serving bowl carved from one block of solid teak wood, 30 cm across, for salads, '
                            'fruit and bread. See how to care for it.',
             'h1': 'Teak Serving Bowl in Solid Teak', 'outline': [], 'direct_answer': SUMMARY, 'sections': [], 'faq': [],
             'fact_slots': {}}
SHOPIFY = {'framework': {'primary': 'hydrogen', 'family': 'shopify', 'router': 'react-router'}}
VITE = {'framework': {'primary': 'vite', 'family': 'react'}}


def product_intent(query_source=HYPOTHESIS):
    return intent_result(brand_name='Heeman', intent='transactional', primary_query='teak serving bowl',
                         secondary_queries=['solid teak bowl'], user_questions=['How do you care for a teak bowl?'],
                         entities=['Heeman'], page_type='product', query_source=query_source)


def product_ctx(site=SHOPIFY, repo_root=None, url='/products/teak-bowl', file=ROUTE, intent=None):
    page = page_record(url, title='Product · Heeman', description='Shop the Heeman product detail page.',
                       h1='Teak Serving Bowl', paragraphs=[COPY],
                       head={'title': head_field('Product · Heeman', file=file, line=21),
                             'description': head_field('Shop the Heeman product detail page.', file=file, line=24)})
    prior = {'intent': intent or product_intent()}
    return page_context(page, site=site, prior=prior, repo_root=repo_root), prior


class ScriptedModel:
    """Answers each page-plan call with the next scripted answer (the last one repeats)."""

    def __init__(self, answers, calls):
        self.answers, self.calls = answers, calls

    def invoke(self, messages):
        packet = json.loads(messages[1].content if isinstance(messages[1].content, str) else messages[1].content[0]['text'])
        self.calls.append(packet)
        answer = self.answers[min(len(self.calls) - 1, len(self.answers) - 1)]
        return type('R', (), {'content': json.dumps(answer)})()


def run_plan(ctx, prior, answers):
    calls = []
    writer = ContentWriter(model_factory=lambda tier, label=None, temperature=None: ScriptedModel(answers, calls), attempts=4)
    return check_page_plan(ctx, prior, writer), calls


def hydrogen_checkout():
    root = Path(tempfile.mkdtemp())
    (root / ROUTE).parent.mkdir(parents=True)
    (root / ROUTE).write_text(PRODUCT_TSX)
    return root


def v2_records(changes):
    ids = {c['id']: c['id'] for c in changes}
    return [change_record_v2(c, ['p_x'], id_by_legacy=ids) for c in changes]


# ---------------------------------------------------------------- intent classification
class IntentClassificationTests(unittest.TestCase):
    def test_page_type_prior_per_page_type(self):
        expected = {'product': 'transactional', 'collection': 'commercial', 'article': 'informational',
                    'docs': 'informational', 'home': 'navigational', 'about': 'navigational', 'other': 'informational'}
        for page_type, intent in expected.items():
            self.assertEqual(page_intent.classify_intent(page_type, [], site_type='ecommerce')['primary_intent'], intent, page_type)

    def test_query_signals_beat_a_weak_prior_and_are_the_evidence(self):
        found = page_intent.classify_intent('article', ['best teak bowls vs acacia bowls'])
        self.assertEqual(found['primary_intent'], 'commercial')
        self.assertEqual({s['term'] for s in found['evidence']['signals']}, {'best', 'vs'})
        self.assertEqual(found['evidence']['page_type_prior'], 'informational')

    def test_brand_query_is_navigational_and_a_blog_list_is_informational(self):
        self.assertEqual(page_intent.classify_intent('other', ['heeman'], brand='Heeman')['primary_intent'], 'navigational')
        self.assertEqual(page_intent.classify_intent('collection', [], site_type='personal')['primary_intent'], 'informational')

    def test_model_refines_only_an_unsure_classifier(self):
        sure = page_intent.classify_intent('product', ['buy teak bowl'])
        self.assertEqual(page_intent.refined_intent(sure, 'informational', 'model'), ('transactional', None))
        unsure = page_intent.classify_intent('other', [])
        self.assertEqual(page_intent.refined_intent(unsure, 'commercial', 'model'), ('commercial', 'model'))
        self.assertEqual(page_intent.refined_intent(sure, 'local', 'model'), ('transactional', None))


    def test_product_and_collection_urls_get_their_page_type(self):
        expected = {'/products/teak-bowl': 'product', '/collections/chairs': 'collection',
                    '/product-category/bowls': 'collection', '/products': 'collection', '/blog/x': 'article'}
        for url, page_type in expected.items():
            self.assertEqual(page_context(page_record(url, title='T')).page_type(), page_type, url)


# ---------------------------------------------------------------- validators
class IntentContentValidatorTests(unittest.TestCase):
    def test_keyword_stuffing_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'repeats "teak bowl"'):
            intent_content_checks.validate_intent_content([('title', 'Teak Bowl | Teak Bowl Shop', True)], COPY, ['teak bowl'])
        with self.assertRaisesRegex(ValueError, 'repeated keyword list'):
            intent_content_checks.reject_keyword_stuffing('bowls, bowls, bowls and more', ['teak'], 'summary')

    def test_invented_price_spec_and_claim_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'numbers not found'):
            intent_content_checks.reject_invented_facts('The bowl costs $49 today.', COPY, 'summary')
        with self.assertRaisesRegex(ValueError, 'specs not in the page facts'):
            intent_content_checks.reject_invented_facts('It is 30 mm thick.', COPY, 'summary')
        with self.assertRaisesRegex(ValueError, 'claims'):
            intent_content_checks.reject_invented_facts('An award-winning bowl with free shipping.', COPY, 'summary')

    def test_grounded_facts_and_verify_placeholders_pass(self):
        intent_content_checks.reject_invented_facts('It measures 30 cm across. [VERIFY: price $49]', COPY, 'summary')


# ---------------------------------------------------------------- page plan with the intent block
class PagePlanIntentBlockTests(unittest.TestCase):
    def test_intent_block_outline_gaps_and_degraded_mode_without_credentials(self):
        ctx, prior = product_ctx(site=VITE)
        result, _ = run_plan(ctx, prior, [GOOD_PLAN])
        block = result['data']['intent']
        self.assertEqual(block['primary_intent'], 'transactional')
        self.assertEqual(block['evidence']['page_type'], 'product')
        self.assertEqual((block['query_source'], block['degraded']), ('model', True))
        self.assertEqual(block['target_queries'][0], {'query': 'teak serving bowl', 'role': 'primary'})
        self.assertEqual(block['questions'], [{'question': 'How do you care for a teak bowl?', 'answered_by': None}])
        gaps = {g['gap'] for g in block['content_gaps']}
        self.assertIn('answer "How do you care for a teak bowl?"', gaps)
        self.assertIn('a clear next step (buy / enquire) for a transactional searcher', gaps)
        self.assertEqual(block['content_outline']['summary'], SUMMARY)
        self.assertEqual(block['content_outline']['faq'], [])

    def test_researched_queries_are_not_degraded(self):
        ctx, _ = product_ctx(intent=product_intent(query_source=RESEARCHED))
        block = page_intent.intent_block(ctx, GOOD_PLAN, max_faq=5)
        self.assertEqual((block['query_source'], block['degraded']), (RESEARCHED, False))

    def test_stuffed_and_invented_answers_go_back_to_the_model(self):
        ctx, prior = product_ctx(site=VITE)
        stuffed = {**GOOD_PLAN, 'h1': 'Teak Serving Bowl - Teak Serving Bowl'}
        priced = {**GOOD_PLAN, 'direct_answer': SUMMARY.replace('across.', 'across and costs $49.')}
        claimed = {**GOOD_PLAN, 'description': GOOD_PLAN['description'].replace('See how', 'Award-winning. See how')}
        result, calls = run_plan(ctx, prior, [stuffed, priced, claimed, GOOD_PLAN])
        errors = result['meta']['errors']
        self.assertEqual(len(calls), 4)
        self.assertIn('repeats "teak serving bowl"', errors[0])
        self.assertIn('numbers not found', errors[1])
        self.assertIn('award-winning', errors[2])
        self.assertEqual(result['data']['h1'], GOOD_PLAN['h1'])

    def test_product_rewrites_are_admin_migrations_bound_by_hydrogen_code(self):
        root = hydrogen_checkout()
        ctx, prior = product_ctx(repo_root=str(root))
        result, calls = run_plan(ctx, prior, [GOOD_PLAN])
        self.assertIn('page_type_guidance', calls[0])
        by_field = {c['field']: c for c in result['changes']}
        title = by_field['head.title']
        self.assertEqual(applier_for(title), 'admin_migration')
        self.assertEqual({k: title['admin'][k] for k in ('platform', 'resource', 'handle', 'field')},
                         {'platform': 'shopify', 'resource': 'product', 'handle': 'teak-bowl', 'field': 'seo.title'})
        self.assertEqual(by_field['head.description']['admin']['field'], 'seo.description')
        self.assertEqual(by_field['content.description_html']['admin']['field'], 'descriptionHtml')
        self.assertIn(by_field['binding.head.meta']['id'], title['depends_on'])
        self.assertEqual(by_field['binding.seo_helper']['code']['file'], 'apps/storefront/app/lib/seo.ts')
        records = [r for c, r in zip(result['changes'], v2_records(result['changes']))
                   if c['field'].startswith(('head.', 'binding.', 'content.description_html'))]
        self.assertEqual(len(records), 8)
        self.assertTrue(all(records))
        self.assertTrue(all(validate_change({k: v for k, v in r.items() if k != 'check'}) == [] for r in records))
        admin = [r for r in records if r['applier'] == 'admin_migration']
        self.assertEqual({r['op'] for r in admin}, {'admin_value'})
        self.assertFalse(any('code' in r for r in admin))


# ---------------------------------------------------------------- Hydrogen head binding
class HydrogenHeadBindingTests(unittest.TestCase):
    def test_snippets_apply_exactly_once_and_rebinding_is_a_no_op(self):
        root = hydrogen_checkout()
        changes = head_binding_changes(ROUTE, 'product', repo_root=str(root))
        self.assertEqual([c['field'] for c in changes], ['binding.seo_helper', 'binding.head.import', 'binding.head.query',
                                                          'binding.head.canonical', 'binding.head.meta'])
        text = PRODUCT_TSX
        for change in changes[1:]:
            self.assertEqual(text.count(change['code']['old_snippet']), 1, change['field'])
            text = text.replace(change['code']['old_snippet'], change['code']['new_snippet'], 1)
        self.assertIn('seo { title description }', text)
        self.assertIn('return seoMeta(product?.seo', text)
        self.assertIn('canonical: productUrl,', text)
        self.assertNotIn('product detail page', text)
        self.assertEqual(binding_edits(text, 'product'), [])
        self.assertIn('export function seoMeta', changes[0]['code']['new_snippet'])


# ---------------------------------------------------------------- content refresh across runs
class ContentRefreshTests(unittest.TestCase):
    def state(self, ctx, run_date, plan=None):
        return {'run_date': run_date, 'contexts': {ctx['page_id']: ctx},
                'results': {ctx['page_id']: {'page_plan': {'status': 'done', 'data': plan or {}}}}}

    def test_fresh_changed_and_stale_across_runs(self):
        ctx, _ = product_ctx(site=VITE)
        facts = dict(ctx.facts)
        out = Path(tempfile.mkdtemp())
        plan = {'intent': {'primary_intent': 'transactional', 'query_source': 'model', 'degraded': True,
                           'target_queries': [{'query': 'teak serving bowl', 'role': 'primary'}], 'questions': [],
                           'content_gaps': [{'gap': 'care', 'source': 'rule'}]}}
        written = write_content_refresh(out, self.state(facts, '2026-01-01', plan))
        self.assertIn(f'content/{facts["page_id"]}.json', written)
        first = json.loads((out / 'content' / f'{facts["page_id"]}.json').read_text())
        self.assertEqual((first['status'], first['intent']['primary_intent']), ('fresh', 'transactional'))
        write_content_refresh(out, self.state(facts, '2026-01-15'))
        second = json.loads((out / 'content' / f'{facts["page_id"]}.json').read_text())
        self.assertEqual((second['status'], second['content_since']), ('fresh', '2026-01-01'))
        edited = {**facts, 'title': 'Teak Serving Bowl · Heeman'}
        write_content_refresh(out, self.state(edited, '2026-02-01'))
        third = json.loads((out / 'content' / f'{facts["page_id"]}.json').read_text())
        self.assertEqual((third['status'], third['previous']['content_hash']), ('changed', first['content_hash']))
        later = build_refresh_record(edited, None, third, run_date='2026-06-01')
        self.assertEqual(later['status'], 'stale')
        self.assertGreater(later['age_days'], CONTENT_STALE_AFTER_DAYS)
        self.assertEqual(json.loads((out / 'content' / 'index.json').read_text())['counts']['changed'], 1)

    def test_hash_ignores_whitespace_only(self):
        ctx, _ = product_ctx(site=VITE)
        facts = dict(ctx.facts)
        self.assertEqual(content_hash(facts), content_hash({**facts, 'title': '  Product ·   Heeman '}))
        self.assertNotEqual(content_hash(facts), content_hash({**facts, 'description': 'Another description.'}))


if __name__ == '__main__':
    unittest.main()
