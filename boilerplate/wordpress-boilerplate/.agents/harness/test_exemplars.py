import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('harness_exemplars', HERE / 'exemplars.py')
ex = importlib.util.module_from_spec(spec); spec.loader.exec_module(ex)


class ExemplarResolverTest(unittest.TestCase):
    def test_manifest_lists_twelve_unique_files(self):
        entries = ex.manifest()
        self.assertEqual(len(entries), 12)
        self.assertEqual(len({e['file'] for e in entries}), 12)
        art = (HERE / 'ART-DIRECTION.md').read_text()
        for entry in entries:
            self.assertEqual(Path(entry['file']).stem, entry['id'])
            self.assertIn('.agents/harness/exemplars/' + entry['file'], art)

    def test_client_dir_wins_over_monorepo_fallback(self):
        name = ex.manifest()[0]['file']
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / 'client'; (root / ex.CLIENT_DIR).mkdir(parents=True)
            (Path(temp) / name).write_bytes(b'monorepo')
            self.assertEqual(ex.exemplars_dir(root), (root.parent.resolve(), 'monorepo'))
            (root / ex.CLIENT_DIR / name).write_bytes(b'client')
            self.assertEqual(ex.exemplars_dir(root), ((root / ex.CLIENT_DIR).resolve(), 'client'))
            result = ex.exemplar_files(root, check=True)
            self.assertEqual([f['id'] for f in result['files']], [ex.manifest()[0]['id']])
            self.assertEqual(len(result['missing']), 11); self.assertEqual(result['changed'], [name])

    def test_absent_and_override(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / 'a' / 'client'; root.mkdir(parents=True)
            self.assertEqual(ex.exemplars_dir(root), (None, None))
            self.assertEqual(ex.exemplar_files(root)['files'], [])
            other = Path(temp) / 'other'; other.mkdir()
            (other / ex.manifest()[1]['file']).write_bytes(b'x')
            self.assertEqual(ex.exemplars_dir(root, other), (other.resolve(), 'override'))

    def test_monorepo_checkout_resolves_all_twelve_when_present(self):
        # In the agency monorepo the images are tracked at boilerplate/ (the parent of each boilerplate).
        root = HERE.parents[1]
        if not (root.parent / ex.manifest()[0]['file']).is_file(): self.skipTest('not in the agency monorepo')
        result = ex.exemplar_files(root, check=True)
        self.assertEqual(result['source'], 'monorepo'); self.assertEqual(result['missing'], []); self.assertEqual(result['changed'], [])


if __name__ == '__main__': unittest.main()
