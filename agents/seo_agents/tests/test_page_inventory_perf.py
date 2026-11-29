"""B11: page_inventory runs in linear time and asset lookups use indexes, with unchanged results."""

from pathlib import Path
import re
import tempfile
import time
import unittest

from seo_agents.codebase_exploration.seo_signal_collectors.technical_seo_signals.performance_assets_collector import referenced_images
from seo_agents.codebase_exploration.source_code_analysis.page_content import page_inventory
from seo_agents.codebase_exploration.source_code_analysis.page_content.page_inventory import (
    ANCHOR, HAS_LETTER, TEXT_NODE, _markup_text, analyze_page_inventory, local_asset)
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.repository_snapshot import snapshot_repository
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.source_index import SourceIndex

OLD_TEXT_NODE = re.compile(r'>([^<>]*[^\W\d_][^<>]*)<', re.S)
SITES = Path(__file__).parent / 'fixtures' / 'sites'


class MarkupTextPerformanceTests(unittest.TestCase):
    def test_long_run_between_brackets_is_linear(self):
        text = '>' + 'x=1;' * 60_000 + '<'  # 240 KB, under the size cap so the regex really runs
        out = {'text_blocks': []}
        started = time.perf_counter()
        _markup_text(SourceIndex({'files': {'a.html': text}}), 'a.html', text, out)
        self.assertLess(time.perf_counter() - started, 0.5)

    def test_large_file_is_skipped_with_limitation(self):
        text = '>' + 'x=1;' * 100_000
        out = {'text_blocks': []}
        _markup_text(SourceIndex({'files': {'a.html': text}}), 'a.html', text, out)
        self.assertEqual(out['text_blocks'], [])
        self.assertEqual(out['limitations'][0]['path'], 'a.html')

    def test_new_text_node_matches_old_on_golden_fixture_templates(self):
        checked = 0
        for path in SITES.rglob('*'):
            if not path.is_file() or path.suffix not in {'.html', '.tsx', '.jsx', '.vue', '.svelte', '.astro', '.liquid', '.php'}:
                continue
            text = path.read_text(errors='ignore')
            old = [m.span(1) for m in OLD_TEXT_NODE.finditer(text)]
            new = [m.span(1) for m in TEXT_NODE.finditer(text) if HAS_LETTER.search(m.group(1))]
            self.assertEqual(old, new, str(path))
            checked += 1
        self.assertGreater(checked, 20)

    def test_anchor_does_not_match_generic_type_parameter_and_is_bounded(self):
        self.assertIsNone(ANCHOR.search('const xs: Array<Abc> = []'))
        unclosed = '<a href="/x">' + 'y' * 5000
        self.assertIsNone(ANCHOR.search(unclosed))
        self.assertEqual(ANCHOR.search('<a href="/x">Go</a>').group(3), 'Go')


class AssetIndexTests(unittest.TestCase):
    def test_local_asset_by_basename_unchanged(self):
        index = SourceIndex({'files': {}, 'assets': {'public/img/hero.jpg': {'size_bytes': 10},
                                                    'src/a/logo.png': {'size_bytes': 2}, 'src/b/logo.png': {'size_bytes': 3}}})
        self.assertEqual(local_asset(index, 'img/hero.jpg')['path'], 'public/img/hero.jpg')
        self.assertEqual(local_asset(index, '/x/hero.jpg'), {'path': 'public/img/hero.jpg', 'match': 'by-file-name', 'size_bytes': 10})
        self.assertIsNone(local_asset(index, 'logo.png'))  # ambiguous: two assets share the name
        self.assertEqual(sorted(index.assets_by_basename['logo.png']), ['src/a/logo.png', 'src/b/logo.png'])

    def test_referenced_images_monorepo_public_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'apps/storefront/app/routes').mkdir(parents=True)
            (root / 'apps/storefront/public').mkdir(parents=True)
            (root / 'apps/storefront/app/routes/home.tsx').write_text(
                'export default function Home() { return <img src="/hero.jpg" alt="Hero" />; }\n')
            (root / 'apps/storefront/public/hero.jpg').write_bytes(b'\xff\xd8' + b'0' * 2000)
            (root / 'apps/storefront/public/unused.png').write_bytes(b'\x89PNG' + b'0' * 2000)
            index = SourceIndex(snapshot_repository(str(root)))
            rows = referenced_images(index, optimizer_files=set())
            self.assertEqual([r['path'] for r in rows], ['apps/storefront/public/hero.jpg'])
            self.assertEqual(rows[0]['referenced_by'], ['apps/storefront/app/routes/home.tsx'])
            self.assertEqual(referenced_images(index, optimizer_files={'apps/storefront/app/routes/home.tsx'}), [])

    def test_page_inventory_runs_on_golden_fixture(self):
        index = SourceIndex(snapshot_repository(str(SITES / 'remix')))
        result = analyze_page_inventory(index)
        self.assertIn('text_blocks', result)
        self.assertTrue(hasattr(page_inventory, 'MAX_MARKUP_TEXT_BYTES'))


if __name__ == '__main__':
    unittest.main()
