"""B9: template-aware inbound links, inbound sources and unknown orphan status."""

import unittest

from seo_agents.codebase_exploration.site_model.site_model_assembly.link_graph import (
    annotate_inbound_links_and_orphans, dynamic_page_patterns)


def page(url, links=(), *, route=None, dynamic=False, status='static'):
    return {'id': 'p_' + url, 'url': url, 'route': route or url, 'is_dynamic': dynamic, 'instance_status': status,
            'links': {'out': list(links)}}


def link(href, el='e1', kind='internal', **extra):
    return {'href': href, 'kind': kind, 'el': el, 'anchor': 'go', 'section': 'main', **extra}


class LinkGraphTemplateTests(unittest.TestCase):
    def test_instance_links_count_for_the_template(self):
        pages = [page('/', [link('/products/a', 'e1')]), page('/collections', [link('/products/b', 'e2')]),
                 page('/products/:handle', route='/products/:handle', dynamic=True, status='template')]
        counts = annotate_inbound_links_and_orphans(pages, patterns=dynamic_page_patterns(pages))
        template = pages[2]['links']
        self.assertEqual(template['in_count'], 2)
        self.assertEqual(template['template_in_count'], 2)
        self.assertEqual(template['in'][0]['from'], '/')
        self.assertEqual(template['in'][0]['to'], '/products/a')
        self.assertFalse(template['orphan_candidate'])
        self.assertEqual(counts, {'/products/:handle': 2})
        self.assertTrue(pages[1]['links']['orphan_candidate'])  # nothing links to /collections

    def test_most_specific_pattern_wins_and_exact_page_first(self):
        pages = [page('/', [link('/products/new', 'e1'), link('/products/x', 'e2')]),
                 page('/products/new'),
                 page('/products/:handle', route='/products/:handle', dynamic=True, status='template'),
                 page('/*', route='/*', dynamic=True, status='template')]
        annotate_inbound_links_and_orphans(pages, patterns=dynamic_page_patterns(pages))
        self.assertEqual(pages[1]['links']['in_count'], 1)
        self.assertEqual(pages[2]['links']['in_count'], 1)
        self.assertEqual(pages[3]['links']['in_count'], 0)

    def test_concrete_instances_roll_up_to_template(self):
        pages = [page('/', [link('/products/a')]), page('/products/a', route='/products/:handle', status='concrete'),
                 page('/products/:handle', route='/products/:handle', dynamic=True, status='template')]
        annotate_inbound_links_and_orphans(pages, patterns=dynamic_page_patterns(pages))
        self.assertEqual(pages[1]['links']['in_count'], 1)
        self.assertEqual(pages[2]['links']['in_count'], 0)
        self.assertEqual(pages[2]['links']['template_in_count'], 1)

    def test_unresolved_shared_layout_links_make_orphans_unknown(self):
        nav = link(None, 'nav1', kind='unresolved', edit={'file': 'app/root.tsx', 'shared': True})
        pages = [page('/', [nav]), page('/about', [nav])]
        annotate_inbound_links_and_orphans(pages)
        self.assertIsNone(pages[1]['links']['orphan_candidate'])
        self.assertEqual(pages[0]['links']['unresolved_out'], 1)

    def test_served_href_counts(self):
        pages = [page('/', [link(None, 'e9', served_href='/about')]), page('/about')]
        annotate_inbound_links_and_orphans(pages)
        self.assertEqual(pages[1]['links']['in_count'], 1)
        self.assertEqual(pages[1]['links']['in'][0]['via'], 'served')
        self.assertFalse(pages[1]['links']['orphan_candidate'])

    def test_duplicate_links_from_same_element_count_once(self):
        pages = [page('/', [link('/about', 'e1'), link('/about/', 'e1'), link('/about', 'e2')]), page('/about')]
        annotate_inbound_links_and_orphans(pages)
        self.assertEqual(pages[1]['links']['in_count'], 2)


if __name__ == '__main__':
    unittest.main()
