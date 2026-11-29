"""B6: the generic routes-skill fallback never turns research/docs/preview HTML into site pages."""

import json
import re
from pathlib import Path

from seo_agents.codebase_exploration.site_model.url_manifest import build_manifest

ROUTES_PROFILE = Path(__file__).resolve().parents[1] / 'src/seo_agents/shared/config/signal_profiles/profiles/routes.json'


def _route(url, file):
    return {'route': url, 'kind': 'page', 'method': 'file-system-convention', 'is_dynamic': False,
            'source': {'location': {'file': file}}}


def _snapshot(sizes):
    return {'files': {path: '<html></html>' for path in sizes},
            'inventory': [{'path': path, 'size_bytes': size} for path, size in sizes.items()]}


def test_fallback_ignores_research_html():
    snapshot = _snapshot({'context/design/reference-research/a.html': 2000, 'public/about.html': 2000,
                          'public/huge.html': 400_000})
    routes = [_route('/context/design/reference-research/a', 'context/design/reference-research/a.html'),
              _route('/about', 'public/about.html'), _route('/huge', 'public/huge.html')]
    pages, notes = build_manifest(snapshot, {'primary': 'unknown'}, routes=routes)
    assert [p['url'] for p in pages] == ['/about']
    assert notes['fallback_routes_skill'] is True
    excluded = {e['template'] for e in notes['excluded'] if e['kind'] == 'non-site-html'}
    assert excluded == {'context/design/reference-research/a.html', 'public/huge.html'}


def test_primary_site_with_empty_adapter_result_does_not_fall_back():
    snapshot = _snapshot({'public/about.html': 2000})
    fingerprint = {'primary': 'remix', 'primary_site': {'root': 'apps/storefront'}}
    pages, notes = build_manifest(snapshot, fingerprint, routes=[_route('/about', 'public/about.html')])
    assert pages == [] and notes['fallback_routes_skill'] is False
    assert any(g.get('gap') == 'primary-site adapter produced no routes' for g in notes['gaps'])


def test_static_html_and_php_conventions_exclude_non_site_folders():
    conventions = {c['adapter']: c for c in json.loads(ROUTES_PROFILE.read_text())['conventions']
                   if c.get('adapter') in {'static-html', 'php-files'}}
    exclude = re.compile(conventions['static-html']['exclude'])
    for raw in ('context/design/previews/approval-board', 'docs/guide', 'reference-research/crawl/home',
                'seo_reports/run', '.agents/notes', 'examples/demo'):
        assert exclude.search(raw), raw
    assert not exclude.search('about') and not exclude.search('blog/post')
    assert re.compile(conventions['php-files']['exclude']).search('fixtures/page')
