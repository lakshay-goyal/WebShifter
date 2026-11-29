"""ModernImageFormatCheck (spec C2): the served format decides, every image source is checked, and each fix is a valid
C1 record (convert_asset + reference edits, one site-scoped Shopify helper edit, the WordPress config/filter/regenerate)."""

from pathlib import Path
import tempfile
import unittest

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.change_proposals.change_record_v2 import change_record_v2
from seo_agents.seo_optimization.technical_seo_checks.media_technical_check import MediaTechnicalCheck
from seo_agents.seo_optimization.technical_seo_checks.modern_image_format_check import ModernImageFormatCheck

from page_context_fixtures import page_context, page_record

RESPONSIVE_IMAGE_TS = '''const SHOPIFY_CDN_HOSTS = ["cdn.shopify.com", "mock.shop"];

function isShopifyImageHost(hostname: string): boolean {
  return SHOPIFY_CDN_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

export function shopifyImageUrl(url: string, width?: number): string {
  if (!width) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!isShopifyImageHost(parsed.hostname)) return url;
  parsed.searchParams.set("width", String(width));
  return parsed.toString();
}
'''
AGENCY_CONFIG = '{\n  "modules": {\n    "media": {\n      "enabled": true,\n      "jpeg_quality": 82,\n      "convert_webp": false\n    }\n  }\n}\n'
MEDIA_PHP = '''<?php
final class Plugin
{
    public function boot(): void
    {
        if ((bool) agency_config('media', 'convert_webp', false)) {
            add_filter('image_editor_output_format', [$this, 'webpOutputFormat'], 10, 3);
        }
    }
}

(new Plugin())->boot();
'''


def write(root, rel, text):
    path = Path(root) / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(text, bytes):
        path.write_bytes(text)
    else:
        path.write_text(text)


def run(ctx):
    return ModernImageFormatCheck().run(ctx, ctx.earlier_results, None)


def ctx_for(images=(), root=None, platform='hydrogen', **facts):
    return page_context(page_record('/products/teak-bowl', title='Teak bowl', images=list(images)), repo_root=root,
                        fingerprint={'primary': platform}, **facts)


def by_url(result):
    return {r['url']: r for r in result['data']['refs']}


def v2(change):
    record = change_record_v2(change, ['p1'])
    assert record is not None, change
    assert validate_change({k: v for k, v in record.items() if k != 'check'}) == [], record
    return record


class FormatDecisionTest(unittest.TestCase):
    def test_a_jpg_name_served_as_webp_passes(self):
        result = run(ctx_for([{'src': 'https://cdn.shopify.com/s/files/teak.jpg?width=640', 'served_type': 'image/webp'}]))
        ref = by_url(result)['https://cdn.shopify.com/s/files/teak.jpg?width=640']
        self.assertEqual((ref['format'], ref['format_source'], ref['modern']), ('webp', 'served', True))
        self.assertEqual(result['changes'], [])
        self.assertEqual(result['data']['share'], 1.0)

    def test_a_webp_name_served_as_png_fails(self):
        ref = by_url(run(ctx_for([{'src': '/img/a.webp', 'served_type': 'image/png'}])))['/img/a.webp']
        self.assertFalse(ref['modern'])

    def test_a_jpeg_with_a_srcset_fails(self):  # regression: media_technical skipped JPEGs that had a srcset
        ref = by_url(run(ctx_for([{'src': '/img/hero.jpg', 'srcset': True}])))['/img/hero.jpg']
        self.assertEqual((ref['format'], ref['modern']), ('jpg', False))

    def test_css_background_og_image_and_picture_source_are_each_reported(self):
        refs = [{'kind': 'css_bg', 'url': '/img/wave.png'}, {'kind': 'picture_source', 'url': '/img/room.jpg'}]
        meta = [{'property': 'og:image', 'content': 'https://www.example.com/img/share.jpg'}]
        result = run(ctx_for(image_refs=refs, meta_tags=meta, head_links=[{'rel': 'icon', 'href': '/favicon.svg'}]))
        kinds = {r['kind']: r for r in result['data']['refs']}
        self.assertEqual({k: kinds[k]['modern'] for k in kinds},
                         {'css_bg': False, 'picture_source': False, 'og_image': False, 'icon': True})

    def test_the_share_is_computed_per_page(self):
        a = run(ctx_for([{'src': '/a.webp'}, {'src': '/b.png'}, {'src': '/c.svg'}, {'src': '/d.avif'}]))
        b = run(ctx_for([{'src': '/a.png'}]))
        self.assertEqual((a['data']['share'], a['data']['modern'], a['data']['total']), (0.75, 3, 4))
        self.assertEqual(b['data']['share'], 0.0)

    def test_third_party_images_are_advice_and_left_out_of_the_first_party_share(self):
        result = run(ctx_for([{'src': 'https://images.example.org/x.png'}, {'src': '/y.webp'}]))
        self.assertEqual(result['changes'], [])
        self.assertIn('images.format.third_party', {a['topic'] for a in result['advice']})
        self.assertEqual((result['data']['share'], result['data']['share_first_party']), (0.5, 1.0))


class FixTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name

    def tearDown(self):
        self.tmp.cleanup()

    def test_a_repo_asset_yields_convert_asset_and_one_reference_edit_per_grep_hit(self):
        write(self.root, 'apps/storefront/public/design-preview/logo.png', b'\x89PNG fake')
        write(self.root, 'apps/storefront/app/Home.tsx', 'export const Home = () => (\n  <img src="/design-preview/logo.png" alt="Logo" />\n);\n')
        write(self.root, 'apps/storefront/app/Footer.tsx', 'const a = "/design-preview/logo.png";\nconst b = "/design-preview/logo.png";\n')
        write(self.root, 'apps/storefront/node_modules/x/logo.png.js', 'logo.png')
        result = run(ctx_for([{'src': '/design-preview/logo.png'}], root=self.root))
        convert = [c for c in result['changes'] if c['op'] == 'convert_asset']
        refs = [c for c in result['changes'] if c['field'] == 'images.format.reference']
        self.assertEqual(len(convert), 1)
        self.assertEqual(convert[0]['asset'], {'src': 'apps/storefront/public/design-preview/logo.png',
                                               'dest': 'apps/storefront/public/design-preview/logo.webp', 'format': 'webp'})
        self.assertEqual(sorted((c['code']['file'], c['code']['line']) for c in refs),
                         [('apps/storefront/app/Footer.tsx', 1), ('apps/storefront/app/Footer.tsx', 2),
                          ('apps/storefront/app/Home.tsx', 2)])
        for change in refs:
            self.assertEqual(change['depends_on'], [convert[0]['id']])
            self.assertIn('logo.webp', change['code']['new_snippet'])
            self.assertEqual(v2(change)['op'], 'replace_snippet')
        record = v2(convert[0])
        self.assertEqual((record['op'], record['applier'], record['requirement']), ('convert_asset', 'code', 'webp'))

    def test_a_shopify_cdn_image_yields_exactly_one_site_scoped_helper_change(self):
        write(self.root, 'packages/components/src/lib/responsive-image.ts', RESPONSIVE_IMAGE_TS)
        images = [{'src': 'https://cdn.shopify.com/s/files/1/a.jpg'}, {'src': 'https://cdn.shopify.com/s/files/1/b.png'}]
        result = run(ctx_for(images, root=self.root))
        self.assertEqual([c['field'] for c in result['changes']], ['images.format.cdn'])
        change = result['changes'][0]
        self.assertIn('if (format) parsed.searchParams.set("format", format);', change['code']['new_snippet'])
        self.assertIn('guard', change)
        other = run(page_context(page_record('/collections/all', title='All', images=images[:1]), repo_root=self.root,
                                 fingerprint={'primary': 'hydrogen'}))
        self.assertEqual(other['changes'][0]['id'], change['id'])  # site-scoped: one id for every page
        self.assertEqual(v2(change)['code']['file'], 'packages/components/src/lib/responsive-image.ts')

    def test_an_already_fixed_helper_gives_no_change(self):
        write(self.root, 'packages/components/src/lib/responsive-image.ts',
              RESPONSIVE_IMAGE_TS.replace('parsed.searchParams.set("width", String(width));',
                                          'parsed.searchParams.set("width", String(width));\n  parsed.searchParams.set("format", "webp");'))
        self.assertEqual(run(ctx_for([{'src': 'https://cdn.shopify.com/s/files/1/a.jpg'}], root=self.root))['changes'], [])

    def test_wordpress_uploads_turn_on_convert_webp_add_the_filter_and_list_the_regenerate_step(self):
        write(self.root, 'agency.config.json', AGENCY_CONFIG)
        write(self.root, 'modules/media/media.php', MEDIA_PHP)
        result = run(ctx_for([{'src': 'https://shop.example.com/app/uploads/2026/01/chair.jpg'}], root=self.root,
                             platform='wordpress'))
        changes = {c['field']: c for c in result['changes']}
        self.assertEqual(set(changes), {'images.format.wp_config', 'images.format.wp_filter_hook', 'images.format.wp_filter',
                                        'images.format.wp_regenerate'})
        self.assertIn('"convert_webp": true', changes['images.format.wp_config']['code']['new_snippet'])
        self.assertIn('wp_get_attachment_image_src', changes['images.format.wp_filter_hook']['code']['new_snippet'])
        regenerate = v2(changes['images.format.wp_regenerate'])
        self.assertEqual((regenerate['applier'], regenerate['op'], regenerate['admin']['command']),
                         ('admin_migration', 'admin_value', 'wp media regenerate --yes'))
        self.assertEqual(changes['images.format.wp_regenerate']['depends_on'], [changes['images.format.wp_config']['id']])
        for change in changes.values():
            v2(change)

    def test_the_generated_mu_plugin_copy_is_never_edited(self):
        write(self.root, 'modules/media/hero.png', b'png')
        write(self.root, 'modules/media/media.php', "<?php echo plugins_url('hero.png', __FILE__);\n")
        write(self.root, 'wordpress/site/web/app/mu-plugins/agency/media/media.php', "<?php echo plugins_url('hero.png');\n")
        result = run(ctx_for([{'src': '/app/mu-plugins/agency/media/hero.png'}], root=self.root, platform='wordpress'))
        files = {(c.get('code') or {}).get('file') or c['asset']['src'] for c in result['changes']}
        self.assertEqual(files, {'modules/media/hero.png', 'modules/media/media.php'})


class MediaTechnicalNoFormatTest(unittest.TestCase):
    def test_media_technical_no_longer_reports_the_format(self):
        ctx = ctx_for([{'src': '/img/hero.jpg', 'format': 'jpg', 'natural': [800, 600], 'rendered': [800, 600],
                        'width': 800, 'height': 600}])
        result = MediaTechnicalCheck().run(ctx, ctx.earlier_results, None)
        self.assertEqual(result['data']['heavy_images'], [])
        self.assertNotIn('images.weight', {a['topic'] for a in result['advice']})


if __name__ == '__main__':
    unittest.main()
