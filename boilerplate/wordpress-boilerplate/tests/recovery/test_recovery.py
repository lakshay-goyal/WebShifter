import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('recovery', Path(__file__).resolve().parents[2] / 'bin/recovery.py')
recovery = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recovery)


class RecoverySafetyTests(unittest.TestCase):
    def bundle(self, root, member='image.txt'):
        root.mkdir()
        (root / 'database.sql.gz').write_bytes(gzip.compress(b'CREATE TABLE fixture (id INT);'))
        with tarfile.open(root / 'uploads.tar.gz', 'w:gz') as archive:
            item = tarfile.TarInfo(member)
            item.size = 4
            archive.addfile(item, io.BytesIO(b'test'))
        manifest = {'schema_version': 1, 'database_prefix': 'wp_', 'site_title_sha256': hashlib.sha256(b'fixture\n').hexdigest(), 'files': {name: hashlib.sha256((root / name).read_bytes()).hexdigest() for name in ['database.sql.gz', 'uploads.tar.gz']}}
        (root / 'manifest.json').write_text(json.dumps(manifest))

    def test_existing_target_is_untouched(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / 'existing'
            target.mkdir()
            marker = target / 'keep.txt'
            marker.write_text('keep')
            with patch.object(recovery, 'command', side_effect=AssertionError('Docker must not run')):
                with self.assertRaises(ValueError): recovery.restore(root / 'missing', target)
            self.assertEqual(marker.read_text(), 'keep')

    def test_corrupt_archive_fails_before_creating_target_or_running_docker(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); bundle = root / 'backup'; self.bundle(bundle)
            (bundle / 'database.sql.gz').write_bytes(b'corrupt')
            with patch.object(recovery, 'command', side_effect=AssertionError('Docker must not run')):
                with self.assertRaises(ValueError): recovery.restore(bundle, root / 'target')
            self.assertFalse((root / 'target').exists())

    def test_traversal_and_links_are_rejected(self):
        for name in ['../outside.txt', '/absolute.txt']:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as directory:
                root = Path(directory); self.bundle(root / 'backup', name)
                with self.assertRaises(ValueError): recovery.validate(root / 'backup')

    def test_valid_bundle_can_be_checked_without_docker(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); self.bundle(root / 'backup')
            manifest, sql, members = recovery.validate(root / 'backup')
            self.assertEqual(sql, b'CREATE TABLE fixture (id INT);')
            self.assertEqual(members, ['image.txt'])

    def test_symlink_archive_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory); bundle = root / 'backup'; self.bundle(bundle)
            with tarfile.open(bundle / 'uploads.tar.gz', 'w:gz') as archive:
                item = tarfile.TarInfo('unsafe-link')
                item.type = tarfile.SYMTYPE
                item.linkname = '/outside'
                archive.addfile(item)
            manifest = json.loads((bundle / 'manifest.json').read_text())
            manifest['files']['uploads.tar.gz'] = hashlib.sha256((bundle / 'uploads.tar.gz').read_bytes()).hexdigest()
            (bundle / 'manifest.json').write_text(json.dumps(manifest))
            with self.assertRaises(ValueError): recovery.validate(bundle)


if __name__ == '__main__': unittest.main()
