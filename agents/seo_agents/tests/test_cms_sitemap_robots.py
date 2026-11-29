"""C4: sitemap / robots on CMS-backed clients are dynamic (Hydrogen routes on the Storefront API) or left to the CMS
(WordPress modules/seo); static stacks keep the static files. Also the sitemap_urls shadowing-bug regression."""

import json
from pathlib import Path

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_optimization.change_proposals.change_record_v2 import change_record_v2
from seo_agents.seo_optimization.change_proposals.site_wide_change_builder import (indexable_site_urls, site_file_changes,
                                                                                   sitemap_urls)

HYDROGEN = Path(__file__).parent / 'fixtures' / 'hydrogen_client'
MISSING = {'robots_txt': {'http_status': 404}, 'sitemap_xml': {'http_status': 404}}


def page(url, **facts):
    return {'page_id': 'p' + url.replace('/', '_'), 'url': url, 'origin': 'https://shop.example', 'site_urls': [],
            'site_served': MISSING, **facts}


def v2(change):
    record = change_record_v2(change)
    assert record is not None, change
    assert validate_change({k: v for k, v in record.items() if k != 'check'}) == []
    return record


def test_sitemap_urls_falls_back_to_the_page_contexts():
    pages = {'a': page('/'), 'b': page('/about'), 'c': page('/cart')}
    assert sitemap_urls(pages, {}) == ['/', '/about']
    assert sitemap_urls(pages, pages['a']) == ['/', '/about']


def test_indexable_site_urls_drops_noindex_redirects_cart_account():
    rows = {'/': {'http_status': 200}, '/about': {'http_status': 200}, '/hidden': {'http_status': 200, 'noindex': True},
            '/old': {'http_status': 301, 'redirects_to': '/'}, '/cart': {'http_status': 200},
            '/account/login': {'http_status': 200}, '/design-preview?preview=1': {'http_status': 200}}
    assert indexable_site_urls(rows) == ['/', '/about']


def test_hydrogen_gets_dynamic_routes_and_no_static_file():
    changes = site_file_changes({'a': page('/', fingerprint={'primary': 'shopify-hydrogen'}, repo_root=str(HYDROGEN))}, None)
    files = {c['code']['file']: c for c in changes}
    assert set(files) == {'apps/storefront/app/lib/sitemap.ts', 'apps/storefront/app/routes/sitemap.tsx',
                          'apps/storefront/app/routes/robots.tsx', 'apps/storefront/app/routes.ts'}
    assert not any(f.endswith(('sitemap.xml', 'robots.txt')) for f in files)
    assert 'sitemap(type: $type)' in files['apps/storefront/app/lib/sitemap.ts']['code']['new_snippet']
    robots = files['apps/storefront/app/routes/robots.tsx']['code']['new_snippet']
    assert 'Disallow: /cart' in robots and 'Disallow: /design-preview' in robots
    routes = files['apps/storefront/app/routes.ts']
    assert routes['code']['old_snippet'].strip() == 'route("*", "routes/catchall.tsx"),'
    assert routes['code']['new_snippet'].index('sitemap.xml') < routes['code']['new_snippet'].index('route("*"')
    for change in changes:
        record = v2(change)
        assert (record['requirement'], record['applier']) == ('hardcoded', 'code')
        assert record['op'] in ('create_file', 'insert_snippet')


def wordpress_checkout(tmp_path, enable_sitemap):
    (tmp_path / 'modules' / 'seo').mkdir(parents=True)
    (tmp_path / 'modules' / 'seo' / 'seo.php').write_text('<?php\n')
    config = {'settings': {'seo': {'enabled': True, 'enable_sitemap': enable_sitemap}}}
    (tmp_path / 'agency.config.json').write_text(json.dumps(config, indent=2) + '\n')
    return {'a': page('/', fingerprint={'primary': 'wordpress-theme'}, repo_root=str(tmp_path))}


def test_wordpress_with_sitemap_enabled_gets_no_file(tmp_path):
    assert site_file_changes(wordpress_checkout(tmp_path, True), None) == []


def test_wordpress_with_sitemap_disabled_turns_the_setting_on(tmp_path):
    [change] = site_file_changes(wordpress_checkout(tmp_path, False), None)
    assert change['code']['file'] == 'agency.config.json'
    assert change['code']['new_snippet'].strip() == '"enable_sitemap": true'
    assert v2(change)['op'] == 'replace_snippet'


def test_static_stack_keeps_the_static_files():
    changes = site_file_changes({'a': page('/'), 'b': page('/about')}, None)
    by_field = {c['field']: c for c in changes}
    assert by_field['site.sitemap_xml']['target']['file'] == 'sitemap.xml'
    assert '<loc>https://shop.example/about</loc>' in by_field['site.sitemap_xml']['value']
    assert 'site.robots_txt' in by_field
