"""B8: opt-in local preview serving, per-template crawl caps and template instances in the manifest."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve import local_preview_strategy as lps
from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.local_preview_strategy import (
    LocalPreviewStrategy, local_base_url_candidates)
from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.site_serving_request import SiteServingRequest
from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.site_serving_strategy_factory import SiteServingStrategyFactory
from seo_agents.codebase_exploration.site_model.site_model_stages.crawl_discovery_stage import (
    CrawlDiscoveryStage, template_caps, template_class)
from seo_agents.codebase_exploration.site_model.url_manifest import _ManifestPages, pattern_regex

CLEAN_ENV = {k: v for k, v in os.environ.items()
             if k not in {'SEO_LOCAL_PREVIEW', 'SEO_START_PREVIEW', 'AGENCY_BASE_URL', 'SEO_CRAWL_TEMPLATE_CAPS'}}


class _Handler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        body = b'<html><body>ok</body></html>'
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class LocalPreviewStrategyTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        env = patch.dict(os.environ, CLEAN_ENV, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.addCleanup(self.tmp.cleanup)

    def serve(self):
        server = ThreadingHTTPServer(('127.0.0.1', 0), _Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        return server.server_address[1]

    def write(self, rel, data):
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data) if not isinstance(data, str) else data)

    def test_registered_right_after_deployed_site_url(self):
        names = [c.__name__ for c in SiteServingStrategyFactory.STRATEGIES_IN_ORDER]
        self.assertEqual(names[:2], ['DeployedSiteUrlStrategy', 'LocalPreviewStrategy'])

    def test_running_server_from_runtime_json_is_measured(self):
        port = self.serve()
        self.write('config/runtime.json', {'httpPort': port})
        self.write('context/bootstrap.json', {'runtime': {'catalog_mode': 'prototype (fixtures)'}})
        request = SiteServingRequest(self.root, {'primary': 'shopify-hydrogen'}, local_preview=True)
        served = LocalPreviewStrategy().try_serve(request)
        self.assertEqual((served.mode, served.base_url), ('local-preview', f'http://127.0.0.1:{port}'))
        described = served.describe()
        self.assertEqual(described['catalog_mode'], 'prototype')
        self.assertFalse(described['started_by_agent'])
        served.close()

    def test_off_by_default(self):
        port = self.serve()
        self.write('config/runtime.json', {'httpPort': port})
        self.assertIsNone(LocalPreviewStrategy().try_serve(SiteServingRequest(self.root, {'primary': 'remix'})))

    def test_env_switch_enables(self):
        port = self.serve()
        self.write('context/bootstrap.json', {'runtime': {'site_url': f'http://127.0.0.1:{port}/'}})
        with patch.dict(os.environ, {'SEO_LOCAL_PREVIEW': '1'}):
            served = LocalPreviewStrategy().try_serve(SiteServingRequest(self.root, {'primary': 'remix'}))
        self.assertEqual(served.base_url, f'http://127.0.0.1:{port}')

    def test_without_start_preview_never_spawns(self):
        self.write('config/runtime.json', {'httpPort': 9})  # nothing listens on the discard port
        self.write('package.json', {'scripts': {'preview': 'vite preview'}})
        calls = []
        strategy = LocalPreviewStrategy(answers=lambda *a, **k: False, runner=lambda *a, **k: calls.append(a))
        with patch('seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.preview_server.start_preview') as start, \
                patch('subprocess.Popen') as popen:
            request = SiteServingRequest(self.root, {'primary': 'shopify-hydrogen'}, local_preview=True)
            self.assertIsNone(strategy.try_serve(request))
        start.assert_not_called()
        popen.assert_not_called()
        self.assertEqual(calls, [])
        self.assertTrue(any('start_preview' in note for note in request.limitations))

    def test_start_preview_wordpress_uses_compose_and_stops_it(self):
        self.write('compose.yaml', 'services: {}\n')
        self.write('config/runtime.json', {'httpPort': 58679})
        calls = []

        class Done:
            returncode = 0

        def runner(argv, **kwargs):
            calls.append(argv)
            return Done()
        strategy = LocalPreviewStrategy(answers=lambda base, **k: len(calls) >= 2, runner=runner)
        served = strategy.try_serve(SiteServingRequest(self.root, {'primary': 'wordpress-block-theme'}, start_preview=True))
        self.assertEqual(served.base_url, 'http://127.0.0.1:58679')
        self.assertTrue(served.describe()['started_by_agent'])
        self.assertEqual(calls, [['docker', 'info'], ['docker', 'compose', 'up', '-d', '--wait']])
        served.close()
        self.assertEqual(calls[-1], ['docker', 'compose', 'stop'])

    def test_start_preview_refuses_without_node_modules(self):
        self.write('apps/storefront/package.json', {'scripts': {'preview': 'react-router build && vite preview'}})
        strategy = LocalPreviewStrategy(answers=lambda *a, **k: False)
        request = SiteServingRequest(self.root, {'primary': 'shopify-hydrogen', 'primary_site': {'root': 'apps/storefront'}},
                                     start_preview=True)
        self.assertIsNone(strategy.try_serve(request))
        self.assertTrue(any('node_modules' in note for note in request.limitations))

    def test_candidates_order_and_local_only(self):
        self.write('context/bootstrap.json', {'runtime': {'site_url': 'http://127.0.0.1:58679'}})
        self.write('config/runtime.json', {'httpPort': 58679})
        self.write('.env', 'DB_PASSWORD=secret\nWP_HOME=http://localhost:8080\n')
        found = local_base_url_candidates(self.root, {'primary': 'wordpress'},
                                          environment={'AGENCY_BASE_URL': 'https://example.com'})
        self.assertEqual(found, ['http://127.0.0.1:58679', 'http://localhost:8080'])
        self.assertTrue(lps._is_local_url('http://[::1]:3000'))


class CrawlTemplateCapTests(unittest.TestCase):
    def test_caps_per_template(self):
        pages = [{'url': '/', 'route': '/', 'is_dynamic': False, 'instance_status': 'static'},
                 {'url': '/products/:handle', 'route': '/products/:handle', 'is_dynamic': True, 'instance_status': 'template'},
                 {'url': '/collections/:handle', 'route': '/collections/:handle', 'is_dynamic': True, 'instance_status': 'template'}]
        found = [(f'/products/x-{n}', '/', None) for n in range(30)] + [(f'/collections/c-{n}', '/', None) for n in range(12)]
        found += [('/about', '/', None), ('/products/from-cart', '/cart', None)]
        state = {'config': {'max_pages': 200}, 'pages': pages, 'measured': {'/': {}}, 'depth': {'/': 0}, 'found': found}
        with patch.dict(os.environ, CLEAN_ENV, clear=True):
            update = CrawlDiscoveryStage()(state)
        targets = [t for t, _, _ in update['frontier']]
        self.assertEqual(sum(t.startswith('/products/') for t in targets), 10)
        self.assertEqual(sum(t.startswith('/collections/') for t in targets), 5)
        self.assertIn('/about', targets)  # static pages are never capped
        self.assertNotIn('/products/from-cart', targets)  # utility pages are not expanded
        self.assertEqual(sorted(update['capped_templates']), ['/collections/:handle', '/products/:handle'])
        state = {**state, **update, 'measured': {t: {} for t in targets} | {'/': {}}}
        with patch.dict(os.environ, CLEAN_ENV, clear=True):
            again = CrawlDiscoveryStage()(state)
        self.assertFalse(any(t.startswith('/products/') for t, _, _ in again['frontier']))

    def test_caps_setting_and_classes(self):
        self.assertEqual(template_caps('{"product": 2}')['product'], 2)
        self.assertEqual(template_caps('not json')['default'], 3)
        self.assertEqual(template_class('/product-category/:slug'), 'collection')
        self.assertEqual(template_class('/product-tag/:slug'), 'taxonomy')
        self.assertEqual(template_class('/product/:slug'), 'product')
        self.assertEqual(template_class('/blog/:slug'), 'default')

    def test_manifest_lists_instances_on_template(self):
        manifest = _ManifestPages(None, ())
        template = manifest.add('/products/:handle', 'product.tsx', 'adapter', is_dynamic=True, status='template')
        manifest.patterns.append((pattern_regex('/products/:handle'), '/products/:handle', 'product.tsx'))
        notes = {'unmatched_urls': []}
        for url in ('/products/a', '/products/b', '/products/a'):
            manifest.add_discovered_url(url, 'crawl', notes)
        self.assertEqual([r['url'] for r in template['instances']], ['/products/a', '/products/b'])
        self.assertEqual(template['instance_count'], 2)


if __name__ == '__main__':
    unittest.main()
