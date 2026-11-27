"""The shared harness source regenerates both boilerplates' skill and harness Markdown.

Run: python3 -m unittest discover -s boilerplate/tests
"""
import importlib.util
from pathlib import Path
import tempfile
import unittest

BOILERPLATE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('harness_src_build', BOILERPLATE / 'harness-src/build.py')
build = importlib.util.module_from_spec(spec); spec.loader.exec_module(build)
TARGETS = build.DEFAULT_TARGETS


def write(root, files):
    for rel, text in files.items():
        path = Path(root) / rel; path.parent.mkdir(parents=True, exist_ok=True); path.write_text(text)


class HarnessSourceTests(unittest.TestCase):
    def test_committed_targets_match_source(self):
        problems = build.drift(build.HERE, TARGETS)
        self.assertEqual(problems, [], 'Run `python3 boilerplate/harness-src/build.py` (or --seed-from-targets after a merge).')

    def test_seed_from_targets_reproduces_every_file_byte_for_byte(self):
        with tempfile.TemporaryDirectory() as d:
            build.seed(Path(d), TARGETS)
            expected, errors = build.plan(Path(d), TARGETS)
            self.assertEqual(errors, [])
            for platform, root in TARGETS.items():
                names = build.managed_files(root)
                self.assertGreaterEqual(len([n for n in names if n.endswith('/SKILL.md')]), 18)
                self.assertEqual(sorted(expected[platform]), names)
                for rel in names:
                    self.assertEqual(expected[platform][rel].encode('utf-8'), (root / rel).read_bytes(), f'{platform}: {rel}')

    def test_shared_lines_are_written_once(self):
        text = (build.HERE / 'skills/ecom-design/SKILL.md').read_text()
        self.assertEqual(text.count('## Reading list'), 1)
        self.assertIn('<!-- platform:shopify -->', text)
        self.assertIn('<!-- platform:wordpress -->', text)

    def test_merge_render_round_trip_cases(self):
        cases = [
            {'shopify': 'a\nb\nc\n', 'wordpress': 'a\nb\nc\n'},
            {'shopify': 'a\nshopify\n\nc\n', 'wordpress': 'a\nwordpress one\n\nwordpress two\nc\n'},
            {'shopify': 'only shopify\n', 'wordpress': None},
            {'shopify': None, 'wordpress': 'no newline at end'},
            {'shopify': 'x\n', 'wordpress': 'x'},
            {'shopify': '', 'wordpress': 'not empty\n'},
            {'shopify': 'completely\ndifferent\n', 'wordpress': 'nothing\nshared\nhere\n'},
        ]
        for texts in cases:
            source = build.merge(texts)
            for platform, text in texts.items():
                self.assertEqual(build.render(source, platform), text, (texts, source))

    def test_single_platform_directive_and_errors(self):
        self.assertIsNone(build.render('<!-- harness-src platforms=wordpress -->\nx\n', 'shopify'))
        self.assertEqual(build.render('<!-- harness-src platforms=wordpress -->\nx\n', 'wordpress'), 'x\n')
        for bad in ['<!-- platform:shopify -->\nx\n',
                    '<!-- /platform -->\n',
                    '<!-- platform:shopify -->\n<!-- platform:wordpress -->\n<!-- /platform -->\n',
                    '<!-- platform:liquid -->\nx\n<!-- /platform -->\n']:
            with self.assertRaises(build.SourceError):
                build.render(bad, 'shopify')
        with self.assertRaises(build.SourceError):
            build.merge({'shopify': '<!-- /platform -->\n', 'wordpress': 'x\n'})

    def test_build_check_prune_and_reseed_on_a_copy(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d); source = d / 'src'
            targets = {'shopify': d / 'sh/.agents', 'wordpress': d / 'wp/.agents'}
            write(targets['shopify'], {'skills/ecom-x/SKILL.md': 'common\nShopify\n', 'harness/A.md': 'same\n'})
            write(targets['wordpress'], {'skills/ecom-x/SKILL.md': 'common\nWordPress\n', 'harness/A.md': 'same\n',
                                         'skills/wp-only.md': 'wp\n', 'harness/templates/ignored.md': 'not managed\n'})
            build.seed(source, targets)
            self.assertFalse((source / 'harness/templates/ignored.md').exists())
            self.assertEqual(build.drift(source, targets), [])
            # Editing the source and building updates both targets.
            (source / 'harness/A.md').write_text('changed once\n')
            self.assertTrue(build.drift(source, targets))
            written, orphans = build.build(source, targets)
            self.assertEqual(len(written), 2); self.assertEqual(orphans, [])
            self.assertEqual((targets['wordpress'] / 'harness/A.md').read_text(), 'changed once\n')
            # A direct target edit (e.g. from a merged branch) is drift until re-seeded.
            (targets['shopify'] / 'skills/ecom-x/SKILL.md').write_text('common\nShopify edited\n')
            self.assertEqual(len(build.drift(source, targets)), 1)
            build.seed(source, targets)
            self.assertEqual(build.drift(source, targets), [])
            # A new target file without a source is reported, and removed only with prune.
            write(targets['shopify'], {'skills/new.md': 'new\n'})
            (source / 'skills/new.md').unlink(missing_ok=True)
            self.assertIn('shopify: .agents/skills/new.md has no harness-src source', build.drift(source, targets))
            _, orphans = build.build(source, targets)
            self.assertEqual(orphans, ['shopify: .agents/skills/new.md'])
            build.build(source, targets, prune=True)
            self.assertFalse((targets['shopify'] / 'skills/new.md').exists())
            self.assertEqual(build.main(['--check', '--source', str(source), '--shopify', str(targets['shopify']),
                                         '--wordpress', str(targets['wordpress'])]), 0)


if __name__ == '__main__':
    unittest.main()
