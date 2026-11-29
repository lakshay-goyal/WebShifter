"""C7: the image_alt check's internal-link step offers the model the most relevant unlinked, indexable site URLs (not the
first 20 in exploration order) and accepts only URLs it was shown."""

import unittest

from seo_agents.seo_optimization.change_proposals.site_wide_change_builder import indexable_site_urls
from seo_agents.seo_optimization.on_page_seo_checks.image_alt_and_internal_links_check import (ImageAltCheck,
                                                                                               link_candidates,
                                                                                               rank_link_candidates)
from seo_agents.seo_optimization.quality_assurance_checks.fact_check_freshness_check import FactCheckFreshnessCheck

from page_context_fixtures import intent_result, page_context, page_record

RELEVANT = '/collections/kettles'


def site_urls():
    """30 unlinked site URLs; the relevant one sits at index 25 (exploration order would cut it off at 20)."""
    rows = [{'url': f'/pages/item-{i:02d}', 'title': f'Item {i:02d}', 'in_model': True} for i in range(30)]
    rows[25] = {'url': RELEVANT, 'title': 'Kettles collection', 'in_model': True}
    return rows


def kettle_page(urls=None, site_pages=None):
    page = page_record('/products/blue-kettle', title='Blue Kettle', paragraphs=['A blue kettle for the stove top.'])
    prior = {'intent': intent_result(primary_query='blue kettle', secondary_queries=[], entities=[])}
    return page_context(page, prior=prior, site_urls=urls if urls is not None else site_urls(),
                        **({'site_pages': site_pages} if site_pages is not None else {}))


class FakeWriter:
    """Records the packet and runs the check's validator on a fixed answer."""

    def __init__(self, answer):
        self.answer, self.packet = answer, None

    def write(self, skill, packet, validate, schema):
        self.packet = packet
        return validate(self.answer), {}


class InternalLinkCandidatesTest(unittest.TestCase):
    def test_the_relevant_url_at_index_25_is_sent(self):
        ctx = kettle_page()
        ranked = rank_link_candidates(ctx, link_candidates(ctx))
        self.assertEqual(len(ranked), 20)
        self.assertEqual(ranked[0]['url'], RELEVANT)
        writer = FakeWriter({'alts': [], 'anchors': [], 'new_links': []})
        ImageAltCheck().run(ctx, ctx.earlier_results, writer)
        self.assertIn(RELEVANT, [u['url'] for u in writer.packet['site_urls']])
        self.assertEqual(len(writer.packet['site_urls']), 20)

    def test_a_url_outside_the_sent_list_is_rejected(self):
        ctx = kettle_page()
        sent = {u['url'] for u in rank_link_candidates(ctx, link_candidates(ctx))}
        unsent = next(u['url'] for u in site_urls() if u['url'] not in sent)
        writer = FakeWriter({'alts': [], 'anchors': [], 'new_links': [{'href': unsent, 'anchor': 'More kettles here', 'section_id': 's1'}]})
        with self.assertRaisesRegex(ValueError, 'new_links\\[0\\].href must be one of site_urls'):
            ImageAltCheck().run(ctx, ctx.earlier_results, writer)

    def test_ranking_is_deterministic(self):
        ctx = kettle_page()
        first = [u['url'] for u in rank_link_candidates(ctx, link_candidates(ctx))]
        again = [u['url'] for u in rank_link_candidates(kettle_page(list(reversed(site_urls()))), link_candidates(ctx))]
        self.assertEqual(first, again)

    def test_weakly_linked_pages_rank_first_when_rows_carry_in_count(self):
        urls = [{'url': '/pages/a', 'title': 'A', 'in_count': 40}, {'url': '/pages/b', 'title': 'B', 'in_count': 0}]
        ctx = kettle_page(urls)
        self.assertEqual([u['url'] for u in rank_link_candidates(ctx, link_candidates(ctx))], ['/pages/b', '/pages/a'])

    def test_noindex_cart_account_and_preview_urls_never_appear(self):
        urls = site_urls()[:5] + [{'url': '/cart', 'title': 'Cart'}, {'url': '/account/login', 'title': 'Account'},
                                  {'url': '/pages/hidden', 'title': 'Blue kettle secrets'},
                                  {'url': '/pages/moved', 'title': 'Blue kettle'}, {'url': '/preview/kettle', 'title': 'Kettle'}]
        site_pages = {'/pages/hidden': {'noindex': True}, '/pages/moved': {'redirects_to': RELEVANT},
                      **{u['url']: {} for u in site_urls()[:5]}}
        ctx = kettle_page(urls, site_pages)
        sent = {u['url'] for u in rank_link_candidates(ctx, link_candidates(ctx))}
        self.assertEqual(sent, {u['url'] for u in site_urls()[:5]})
        self.assertEqual(indexable_site_urls({'/cart': {}, '/a': {}, '/b': {'noindex': True}}), ['/a'])

    def test_link_inserts_are_tagged_with_the_links_requirement(self):
        ctx = kettle_page()
        section = next(sid for sid, s in [(f's{i + 1}', s) for i, s in enumerate(ctx['sections'])] if not s['data_driven'])
        writer = FakeWriter({'alts': [], 'anchors': [], 'new_links': [{'href': RELEVANT, 'anchor': 'Browse all kettles', 'section_id': section}]})
        result = ImageAltCheck().run(ctx, ctx.earlier_results, writer)
        (change,) = [c for c in result['changes'] if c['field'] == 'links.new']
        self.assertEqual((change['check'], change['requirement']), ('image_alt', 'links'))


class ConditionalFactCheckTest(unittest.TestCase):
    def test_fact_check_applies_to_articles_only(self):
        self.assertFalse(FactCheckFreshnessCheck().applies(kettle_page()))
        article = page_context(page_record('/blog/descaling-a-kettle', title='Descaling a kettle'))
        self.assertTrue(FactCheckFreshnessCheck().applies(article))


if __name__ == '__main__':
    unittest.main()
