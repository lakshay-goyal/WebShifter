"""Repository snapshot coverage and the HTTP probe (the deterministic parts of the former corpus/evidence tests;
the legacy LLM category extractor cases were removed with the extractors)."""

from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from seo_agents.codebase_exploration.live_site_measurement.http_probe import probe
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.repository_snapshot import snapshot_repository


class CorpusEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.repo = Path(self.temp.name)
        self.write('index.html', '<html lang="en"><head><title>Tea shop</title><meta name="keywords" content="jasmine, tea"></head>\n'
                   '<body><nav>Shared navigation</nav><main><h1>Jasmine tea</h1><p>Organic jasmine tea.</p>'
                   '<a href="/about?lang=en#story">Our story</a><a href="/about?lang=en#other">Story again</a>'
                   '<a href="https://elsewhere.test/page">External</a></main></body></html>')
        self.write('about.html', '<title>Our story</title><nav>Shared navigation</nav><main><h1>Growers</h1><p>Our growing methods.</p></main>')

    def write(self, name, text):
        path = self.repo / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        return path

    def test_inventory_continues_after_capture_cap_and_records_real_exclusions(self):
        self.write('.vitepress/config.ts', 'export default {title: "Docs"}')
        self.write('.next/routes-manifest.json', '{"staticRoutes":[]}')
        self.write('.env', 'SECRET=do-not-read')
        self.write('node_modules/vendor/index.js', 'not in scope')
        for index in range(8):
            self.write(f'content/{index}.md', 'Source content ' * 30)
        snapshot = snapshot_repository(self.repo, max_files=2)
        rows = {r['path']: r for r in snapshot['inventory']}
        self.assertIn('.next/routes-manifest.json', rows)
        self.assertIn('.vitepress/config.ts', rows)
        self.assertEqual(rows['.env']['reason'], 'credential-or-secret')
        self.assertEqual(rows['node_modules']['kind'], 'subtree')
        self.assertIn('content/7.md', rows)
        self.assertTrue(snapshot['coverage']['inventory_complete_within_scope'])
        self.assertFalse(snapshot['coverage']['capture_complete_within_scope'])
        self.assertGreater(snapshot['coverage']['file_status_counts']['not_loaded'], 0)

    def test_unicode_capture_boundary_is_truncated_instead_of_lost(self):
        self.write('content.txt', '茶' * 100)
        snapshot = snapshot_repository(self.repo, max_file_bytes=7)
        self.assertEqual(snapshot['files']['content.txt'], '茶茶')
        row = next(r for r in snapshot['inventory'] if r['path'] == 'content.txt')
        self.assertEqual(row['status'], 'truncated')

    def test_http_probe_does_not_follow_cross_origin_redirect(self):
        response = Mock(code=302, headers={'Location': 'https://outside.test/target'})
        response.__enter__ = Mock(return_value=response)
        response.__exit__ = Mock(return_value=False)
        opener = Mock()
        opener.open.return_value = response
        with patch('seo_agents.codebase_exploration.live_site_measurement.http_probe.build_opener', return_value=opener):
            result = probe({'url': 'https://example.test/', 'timeout': 1, 'max_body_bytes': 100})
        self.assertEqual(result['status'], 'redirect-out-of-scope')
        self.assertEqual(opener.open.call_count, 1)

    def test_http_baseline_measures_initial_response_without_inventing_browser_metrics(self):
        response = Mock(code=200, headers={'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex'})
        response.__enter__ = Mock(return_value=response)
        response.__exit__ = Mock(return_value=False)
        response.read.side_effect = [b'<', b'title>Runtime</title>']
        opener = Mock()
        opener.open.return_value = response
        with patch('seo_agents.codebase_exploration.live_site_measurement.http_probe.build_opener', return_value=opener), patch(
                'seo_agents.codebase_exploration.live_site_measurement.http_probe.time.perf_counter', side_effect=[0, 0.02, 0.035, 0.05]):
            result = probe({'url': 'https://example.test/', 'timeout': 1, 'max_body_bytes': 100})
        self.assertEqual(result['status'], 'success')
        self.assertEqual(result['request_to_headers_ms'], 20)
        self.assertEqual(result['request_to_first_body_byte_ms'], 35)
        self.assertEqual(result['initial_html'], '<title>Runtime</title>')
        self.assertEqual(result['headers']['x-robots-tag'], 'noindex')
        self.assertNotIn('lcp', result)


    def test_snapshot_excludes_secrets_external_symlinks_and_report_files(self):
        (self.repo / '.env').write_text('SECRET=hidden')
        (self.repo / 'private.key').write_text('private')
        (self.repo / 'external.html').symlink_to('/etc/hosts')
        (self.repo / 'seo_reports').mkdir()
        (self.repo / 'seo_reports' / 'content.json').write_text('old inventory')
        (self.repo / 'component.vue').write_text('<h2>Vue source</h2>')
        snapshot = snapshot_repository(self.repo)
        self.assertEqual(set(snapshot['files']), {'index.html', 'about.html', 'component.vue'})


if __name__ == '__main__':
    unittest.main()
