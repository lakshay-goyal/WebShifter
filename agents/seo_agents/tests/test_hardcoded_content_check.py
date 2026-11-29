"""HardcodedContentCheck (spec C3): typed classifiers, allowlists, harness findings, the prototype catalog, the
code + admin_migration fix pairs and the generated admin migration scripts."""

import json
from pathlib import Path
import tempfile
import unittest

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.change_proposals.admin_migration_script import shopify_import_script, wordpress_commands
from seo_agents.seo_optimization.change_proposals.change_record_v2 import admin_migration_entry, change_record_v2
from seo_agents.seo_optimization.technical_seo_checks import hardcoded_content_check as hc
from seo_agents.seo_optimization.technical_seo_checks.hardcoded_content_check import (HardcodedContentCheck,
                                                                                    check_hardcoded)

CART = '''import { useRouteLoaderData } from "react-router";
import type { loader as rootLoader } from "~/root";

export function CartCheckoutAction() {
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const accent = "#126747";
  return (
    <div className="grid gap-2">
      <p className="text-on-surface-secondary text-xs">Taxes and shipping are calculated at checkout.</p>
      <button type="submit">Add to cart</button>
    </div>
  );
}
'''
HOME = '''export default function Home() {
  return (
    <main>
      <img src="/images/hero-chair.jpg" alt="" />
      <a href="tel:+919876543210">Call +91 98765 43210</a>
      <p>Chairs from ₹4,999 only this week</p>
      <a href="http://localhost:3000/collections/all">Shop</a>
    </main>
  );
}
'''
SETTINGS_TS = '''const SETTINGS_QUERY = gql(
  `query StoreSettings { metaobject(handle:{type:"agency_storefront_settings",handle:"published"}) { fields { key value } } }`,
);
'''
DEFAULTS_TS = '''export const SETTINGS_DEFAULTS = {
  brand_name: "",
  enquiry_phone: "",
  language: "EN",
};
'''
HERO_PHP = '''<?php
/**
 * Title: Hero statement
 */
?>
<!-- wp:group -->
<div class="wp-block-group">
		<!-- wp:heading {"level":1,"fontSize":"xxx-large"} -->
		<h1 class="wp-block-heading has-xxx-large-font-size">Design that earns attention. Systems that keep it.</h1>
		<!-- /wp:heading -->
</div>
<!-- /wp:group -->
'''
PREVIEW_PHP = '''<?php
$assets = 'http://127.0.0.1:58679/app/uploads/heeman-preview/';
'''


def write(root, rel, text):
    path = Path(root) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8') if isinstance(text, str) else path.write_bytes(text)


def hydrogen_site(root, *, prototype=False, harness=None):
    write(root, 'apps/storefront/package.json', json.dumps({'dependencies': {'@shopify/hydrogen': '2025.1.0'}}))
    write(root, 'apps/storefront/app/routes.ts', 'export default [];\n')
    write(root, 'apps/storefront/app/components/CartCheckoutAction.tsx', CART)
    write(root, 'apps/storefront/app/routes/home.tsx', HOME)
    write(root, 'apps/storefront/app/lib/settings.ts', SETTINGS_TS)
    write(root, 'apps/storefront/app/lib/money.ts', 'export const fmt = (n: number) => `₹${n}`;\nconst LABEL = "Rs 100";\n')
    write(root, 'apps/storefront/app/locales/en.json', json.dumps({'cart': {'add': 'Add to cart'}}))
    write(root, 'apps/storefront/public/images/hero-chair.jpg', b'\xff\xd8\xff')
    write(root, 'packages/commerce-core/src/settings.ts', DEFAULTS_TS)
    write(root, 'apps/storefront/.env.example', '# Prototype catalog\n# PROTOTYPE_CATALOG=1\n')
    if prototype:
        write(root, 'apps/storefront/public/prototype-catalog/HF-001/01-primary-1400.webp', b'RIFF')
        write(root, 'apps/storefront/app/lib/prototype-catalog/prototype-catalog-records.generated.json',
              json.dumps({'products': [{'sku': 'HF-001', 'handle': 'hf-001-chair', 'title': 'Grey Chair',
                                        'description': 'A chair.', 'tags': ['swivel'], 'categories': ['executive']}]}))
    if harness is not None:
        write(root, 'context/evidence/editability-report.json', json.dumps(
            {'schema_version': 1, 'outcome': 'blocked', 'layers': {'contract': {'outcome': 'failed', 'errors': [],
                                                                               'findings': harness}}}))


def wordpress_site(root):
    write(root, 'agency.config.json', json.dumps({'modules': []}))
    write(root, 'wordpress/themes/agency-block-theme/theme.json', json.dumps({'customTemplates': [{'title': 'Blank'}]}))
    write(root, 'wordpress/themes/agency-block-theme/patterns/hero-statement.php', HERO_PHP)
    write(root, 'wordpress/site/heeman-preview.php', PREVIEW_PHP)


def page(root, **extra):
    return {'page_id': 'home', 'url': '/', 'site_items_owner': True, 'repo_root': str(root), 'fingerprint': {},
            'heading_records': [], 'sections': [], 'site_pages': {}, **extra}


def by_field(result, part):
    return [c for c in result['site_changes'] if part in c['field']]


class ClassifierTests(unittest.TestCase):
    def scan(self):
        return hc.SourceScan('/nonexistent', 'shopify', hc.Allowlist(), {'grey executive chair'})

    def kind(self, line, rel='apps/storefront/app/routes/home.tsx'):
        finding = hc.line_finding(rel, 1, line, self.scan())
        return finding.kind if finding else None

    def test_each_classifier_hits_its_positive_case(self):
        self.assertEqual(self.kind('<p>Chairs from ₹4,999 only</p>'), 'price')
        self.assertEqual(self.kind('<p>Call us on +91 98765 43210 today</p>'), 'phone')
        self.assertEqual(self.kind('<a href="mailto:sales@heeman.in">Write</a>'), 'email')
        self.assertEqual(self.kind('<p>12 MG Road, Sector 5, Gurugram 122001</p>'), 'address')
        self.assertEqual(self.kind('<h2>Grey Executive Chair</h2>'), 'product_name')
        self.assertEqual(self.kind('<p>Taxes and shipping are calculated at checkout.</p>'), 'policy_claim')
        self.assertEqual(self.kind('const API = "http://127.0.0.1:8080/api";'), 'localhost_url')
        self.assertEqual(self.kind('<p>We build brands, websites and commerce experiences for real businesses.</p>'),
                         'long_copy')

    def test_negatives_are_skipped(self):
        self.assertIsNone(self.kind('const accent = "#126747";'))
        self.assertIsNone(self.kind('<path d="M0 0 24 24 12 12 0 0 1 2 3 4"/>'))
        self.assertIsNone(self.kind('<a href="mailto:hello@example.test">x</a>'))
        self.assertIsNone(self.kind('<div className="grid gap-2 text-xs md:grid-cols-2 lg:grid-cols-3 px-4 py-2 mx-auto">'))
        self.assertIsNone(self.kind('throw new Error("Publish storefront settings in Agency Admin before using it.");'))
        self.assertIsNone(self.kind('<p>We build brands, websites and commerce experiences for real businesses.</p>',
                                    rel='apps/storefront/app/components/Card.tsx'))

    def test_short_ui_strings_are_microcopy_not_findings(self):
        scan = self.scan()
        self.assertIsNone(hc.line_finding('apps/storefront/app/routes/home.tsx', 3, '<button>Add to cart</button>', scan))
        self.assertEqual(scan.microcopy[0]['text'], 'Add to cart')


class HydrogenTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_literal_gives_code_change_and_admin_migration_linked_by_depends_on(self):
        hydrogen_site(self.root)
        result = check_hardcoded(page(self.root, fingerprint={'primary': 'shopify-hydrogen', 'family': 'shopify-hydrogen'}))
        self.assertEqual(result['status'], 'done')
        code = by_field(result, 'policy_claim.cart_checkout_note')
        code_change = next(c for c in code if c['applier'] == 'code')
        admin_change = next(c for c in code if c['applier'] == 'admin_migration')
        self.assertEqual(admin_change['depends_on'], [code_change['id']])
        self.assertEqual(code_change['severity'], 'major')
        self.assertEqual(code_change['requirement'], 'hardcoded')
        self.assertEqual(code_change['code']['file'], 'apps/storefront/app/components/CartCheckoutAction.tsx')
        self.assertIn('Taxes and shipping are calculated at checkout.', code_change['code']['old_snippet'])
        self.assertIn('rootData?.settings.cart_checkout_note ?', code_change['code']['new_snippet'])
        self.assertEqual(admin_change['admin'], {
            'platform': 'shopify', 'resource': 'metaobject', 'type': 'agency_storefront_settings', 'handle': 'published',
            'field': 'cart_checkout_note', 'value': 'Taxes and shipping are calculated at checkout.',
            'script': 'context/seo/admin-migration/shopify-import.mjs',
            'where_in_admin': 'Agency Admin > Settings > cart checkout note'})
        defaults = by_field(result, 'settings_defaults')[0]
        self.assertIn('cart_checkout_note: "",', defaults['code']['new_snippet'])
        self.assertIn(defaults['id'], code_change['depends_on'])

    def test_records_validate_as_v2_and_give_a_migration_entry(self):
        hydrogen_site(self.root, prototype=True)
        result = check_hardcoded(page(self.root))
        records = {c['id']: change_record_v2(c) for c in result['site_changes']}
        self.assertTrue(records)
        for legacy, record in records.items():
            self.assertIsNotNone(record, legacy)
            self.assertEqual(validate_change({k: v for k, v in record.items() if k != 'check'}), [])
            self.assertEqual(record['check'], 'hardcoded')
        admin = next(r for r in records.values() if r['applier'] == 'admin_migration' and r['admin']['field'] == 'cart_checkout_note')
        entry = admin_migration_entry(admin)
        self.assertEqual((entry['type'], entry['handle'], entry['field']), ('agency_storefront_settings', 'published', 'cart_checkout_note'))
        self.assertEqual(entry['depends_on_code'], admin['depends_on'])

    def test_other_classifier_findings_and_existing_keys(self):
        hydrogen_site(self.root)
        result = check_hardcoded(page(self.root))
        kinds = {(f['path'].rsplit('/', 1)[-1], f['kind']) for f in result['data']['findings']}
        self.assertIn(('home.tsx', 'localhost_url'), kinds)
        self.assertIn(('home.tsx', 'image_path'), kinds)
        self.assertIn(('home.tsx', 'phone'), kinds)
        self.assertIn(('home.tsx', 'price'), kinds)
        self.assertFalse(any(f['path'].endswith('money.ts') for f in result['data']['findings']))
        localhost = by_field(result, 'localhost_url')[0]
        self.assertEqual(localhost['severity'], 'critical')
        self.assertIn('href="/collections/all"', localhost['code']['new_snippet'])
        self.assertFalse([c for c in result['site_changes'] if c['applier'] == 'admin_migration' and 'localhost' in c['field']])
        phone_admin = [c for c in by_field(result, '.phone.') if c['applier'] == 'admin_migration']
        self.assertEqual(phone_admin[0]['admin']['field'], 'enquiry_phone')

    def test_locale_file_labels_are_allowed(self):
        hydrogen_site(self.root)
        result = check_hardcoded(page(self.root))
        self.assertFalse(any('locales' in f['path'] for f in result['data']['findings']))
        self.assertFalse(any('Add to cart' in f['text'] for f in result['data']['findings']))
        allow = hc.read_allowlist(self.root)
        self.assertIn('add to cart', allow.microcopy)
        self.assertIn('apps/storefront/app/locales/en.json', allow.string_files)

    def test_editability_exceptions_and_agency_owned_paths_are_allowed(self):
        hydrogen_site(self.root)
        line = '      <p className="text-on-surface-secondary text-xs">Taxes and shipping are calculated at checkout.</p>'
        import hashlib
        write(self.root, 'context/design/editability.json', json.dumps({
            'exceptions': [{'path': 'apps/storefront/app/components/CartCheckoutAction.tsx', 'line': 9,
                            'sha256': hashlib.sha256(line.encode()).hexdigest(), 'category': 'engineering-invariant',
                            'reason': 'legal copy'}],
            'agency_owned': [{'paths': ['apps/storefront/app/routes']}]}))
        result = check_hardcoded(page(self.root))
        self.assertEqual(result['data']['findings'], [])

    def test_harness_report_findings_are_tagged_harness(self):
        hydrogen_site(self.root, harness=[
            {'path': 'apps/storefront/app/components/CartCheckoutAction.tsx', 'line': 9, 'reasons': ['literal presentation text']},
            {'path': 'apps/storefront/app/components/CartCheckoutAction.tsx', 'line': 6, 'reasons': ['literal color']},
            {'path': 'apps/admin/app/x.tsx', 'line': 1, 'reasons': ['literal presentation text']}])
        scan = hc.SourceScan(str(self.root), 'shopify', hc.read_allowlist(self.root), set())
        files = hc.scan_files(self.root, 'shopify')
        found = hc.harness_findings(self.root, scan, {rel for rel, _ in files})
        self.assertEqual(list(found), [('apps/storefront/app/components/CartCheckoutAction.tsx', 9)])
        self.assertEqual(found[('apps/storefront/app/components/CartCheckoutAction.tsx', 9)].sources, ['harness'])
        result = check_hardcoded(page(self.root))
        merged = [f for f in result['data']['findings'] if f['line'] == 9]
        self.assertEqual(merged[0]['source'], 'harness+seo')

    def test_provenance_literals_are_listed(self):
        hydrogen_site(self.root)
        ctx = page(self.root, site_items_owner=False, heading_records=[
            {'level': 1, 'text': 'Office chairs', 'edit': {'kind': 'literal', 'file': 'apps/storefront/app/routes/home.tsx', 'line': 3}},
            {'level': 2, 'text': 'From the CMS', 'edit': {'kind': 'cms'}}])
        result = check_hardcoded(ctx)
        self.assertEqual([r['text'] for r in result['data']['provenance_literals']], ['Office chairs'])
        self.assertEqual(result['site_changes'], [])


class PrototypeCatalogTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def critical(self, result):
        return [c for c in result['site_changes'] if c['severity'] == 'critical' and c['field'].startswith('prototype_catalog.import')]

    def test_response_header_gives_one_critical_site_finding_and_a_blocked_outcome(self):
        hydrogen_site(self.root)
        result = check_hardcoded(page(self.root, http={'headers': {'X-Prototype-Catalog': '1'}}))
        self.assertEqual(len(self.critical(result)), 1)
        self.assertEqual(result['data']['outcome'], hc.PROTOTYPE_BLOCKED)
        listed = sum(f['severity'] == 'critical' for f in result['data']['findings'])
        self.assertEqual(result['data']['counts'].get('critical'), listed + 1)   # the scorecard reads these counts
        not_owner = check_hardcoded(page(self.root, site_items_owner=False, http={'headers': {'x-prototype-catalog': '1'}}))
        self.assertEqual(not_owner['site_changes'], [])

    def test_catalog_files_give_an_import_migration_and_the_flag_off(self):
        hydrogen_site(self.root, prototype=True)
        result = check_hardcoded(page(self.root))
        migration = self.critical(result)[0]
        self.assertEqual(migration['applier'], 'admin_migration')
        products = migration['admin']['value']['products']
        self.assertEqual(products[0]['handle'], 'hf-001-chair')
        self.assertEqual(products[0]['images'], ['/prototype-catalog/HF-001/01-primary-1400.webp'])
        flag = by_field(result, 'prototype_catalog.flag')[0]
        self.assertEqual(flag['code']['new_snippet'], 'PROTOTYPE_CATALOG=0')
        self.assertEqual(flag['depends_on'], [migration['id']])
        self.assertEqual(result['data']['prototype_catalog']['product_count'], 1)

    def test_env_signal_and_allow_prototype(self):
        hydrogen_site(self.root)
        status = hc.prototype_catalog_status(self.root, hc.PageContext.of(page(self.root, run_env={'PROTOTYPE_CATALOG': '1'})))
        self.assertTrue(status['active'])
        with_token = hc.PageContext.of(page(self.root, run_env={'PROTOTYPE_CATALOG': '1', 'PRIVATE_STOREFRONT_API_TOKEN': 'x'}))
        self.assertFalse(hc.prototype_catalog_status(self.root, with_token)['active'])
        allowed = check_hardcoded(page(self.root, run_env={'PROTOTYPE_CATALOG': '1'}, allow_prototype=True))
        self.assertEqual(by_field(allowed, 'prototype_catalog.import')[0]['severity'], 'major')
        self.assertNotEqual(allowed['data']['outcome'], hc.PROTOTYPE_BLOCKED)

    def test_no_catalog_no_finding(self):
        hydrogen_site(self.root)
        result = check_hardcoded(page(self.root))
        self.assertEqual(by_field(result, 'prototype_catalog'), [])
        self.assertFalse(result['data']['prototype_catalog']['active'])


class WordPressTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        wordpress_site(self.root)
        self.result = check_hardcoded(page(self.root))

    def tearDown(self):
        self.tmp.cleanup()

    def test_pattern_literal_binds_to_the_site_content_source(self):
        code = next(c for c in by_field(self.result, 'long_copy') if c['applier'] == 'code')
        admin = next(c for c in by_field(self.result, 'long_copy') if c['applier'] == 'admin_migration')
        self.assertIn('"bindings":{"content":{"source":"agency/site-content","args":{"key":"hero_statement_text"}}}',
                      code['code']['new_snippet'])
        self.assertEqual(admin['admin']['field'], 'agency_hero_statement_text')
        self.assertEqual(admin['admin']['command'],
                         "wp option update agency_hero_statement_text 'Design that earns attention. Systems that keep it.'")
        self.assertEqual(admin['depends_on'], [code['id']])
        module = by_field(self.result, 'site_content_module')[0]
        self.assertEqual(module['code']['old_snippet'], '')
        self.assertIn("register_block_bindings_source('agency/site-content'", module['code']['new_snippet'])
        self.assertIn(module['id'], code['depends_on'])
        for change in self.result['site_changes']:
            self.assertIsNotNone(change_record_v2(change), change['field'])

    def test_localhost_preview_url_uses_content_url(self):
        change = by_field(self.result, 'localhost_url')[0]
        self.assertEqual(change['severity'], 'critical')
        self.assertEqual(change['code']['new_snippet'], "$assets = content_url( 'uploads/heeman-preview/' );")


class SkipTests(unittest.TestCase):
    def test_skipped_without_checkout_or_cms(self):
        self.assertEqual(check_hardcoded(page('/nonexistent-root'))['status'], 'skipped')
        with tempfile.TemporaryDirectory() as tmp:
            write(tmp, 'index.html', '<p>Hello</p>')
            self.assertEqual(check_hardcoded(page(tmp))['status'], 'skipped')

    def test_check_class(self):
        check = HardcodedContentCheck()
        self.assertEqual((check.name, check.seo_category, check.requirement, check.uses_model),
                         ('hardcoded', 'technical', 'hardcoded', False))
        self.assertTrue((Path(hc.__file__).parents[2] / 'shared/config/prompts/onpage' / check.skill / 'SKILL.md').is_file())
        self.assertIn('onpage.hardcoded', __import__('seo_agents.shared.config.agent_tool_registry',
                                                     fromlist=['AGENT_TOOLS']).AGENT_TOOLS)


class ScriptTests(unittest.TestCase):
    ENTRIES = [
        {'id': 'mig_1', 'platform': 'shopify', 'resource': 'metaobject', 'type': 'agency_storefront_settings',
         'handle': 'published', 'field': 'cart_checkout_note', 'value': 'Taxes at checkout.'},
        {'id': 'mig_2', 'platform': 'shopify', 'resource': 'product', 'handle': 'prototype-catalog', 'field': 'catalog_import',
         'value': {'products': [{'handle': 'hf-001', 'title': 'Chair', 'images': ['/p/1.webp']}]}},
        {'id': 'mig_3', 'platform': 'shopify', 'resource': 'redirect', 'handle': '/old', 'field': 'path',
         'value': {'from': '/old', 'to': '/new'}},
        {'id': 'mig_4', 'platform': 'wordpress', 'resource': 'option', 'field': 'agency_hero_title', 'value': "It's here"},
        {'id': 'mig_5', 'platform': 'wordpress', 'resource': 'post_meta', 'handle': 12, 'field': '_seo', 'value': {'a': 1}},
    ]

    def test_shopify_import_script(self):
        script = shopify_import_script(self.ENTRIES)
        for needle in ('metaobjectUpsert', 'productUpdate', 'productCreate', 'productCreateMedia', 'urlRedirectCreate',
                       'process.env.SHOPIFY_ADMIN_TOKEN', '--apply', '"cart_checkout_note"', 'dry run'):
            self.assertIn(needle, script)
        self.assertNotIn('agency_hero_title', script)
        self.assertTrue(script.startswith('#!/usr/bin/env node'))

    def test_wordpress_commands(self):
        text = wordpress_commands(self.ENTRIES)
        self.assertIn("run wp option update agency_hero_title 'It'\"'\"'s here'", text)
        self.assertIn("run wp post meta update 12 _seo '{\"a\": 1}'", text)
        self.assertIn('APPLY:-0', text)
        self.assertNotIn('cart_checkout_note', text)


if __name__ == '__main__':
    unittest.main()


def test_bound_block_fallback_text_is_not_hardcoded():
    """A core block whose opener binds `metadata.bindings.content` renders the bound value; its literal is the editor
    fallback, so the re-scan after a binding fix must not flag it again (W04 / W05)."""
    from seo_agents.seo_optimization.technical_seo_checks.hardcoded_content_check import bound_block_content
    bound = ['<!-- wp:paragraph {"metadata":{"bindings":{"content":{"source":"agency/site-content"}}}} -->',
             '<p>Long fallback copy that the binding replaces.</p>', '<!-- /wp:paragraph -->']
    plain = ['<!-- wp:paragraph -->', '<p>Long literal copy.</p>', '<!-- /wp:paragraph -->']
    assert bound_block_content(bound, 1) and not bound_block_content(plain, 1)
