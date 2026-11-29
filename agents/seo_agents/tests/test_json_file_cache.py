"""JsonFileCache writes: missing directories are created and concurrent writers of one key never collide."""

from contextlib import redirect_stdout
from concurrent.futures import ThreadPoolExecutor
import io
from pathlib import Path
import tempfile
import threading
import unittest

from seo_agents.shared.workflow_support.json_file_cache import JsonFileCache


class JsonFileCacheWriteTests(unittest.TestCase):
    def test_set_creates_missing_nested_cache_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache = JsonFileCache(Path(tmp) / 'not' / 'yet' / 'there')
            out = io.StringIO()
            with redirect_stdout(out):
                cache.set('ab' + 'c' * 62, {'v': 1}, endpoint='x')
            self.assertEqual(cache.get('ab' + 'c' * 62), {'v': 1})
            self.assertNotIn('cache write failed', out.getvalue())

    def test_concurrent_writes_of_the_same_key_do_not_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            cache = JsonFileCache(Path(tmp) / 'kw')
            key = JsonFileCache.key('POST', 'https://example.test', None, {'seed': 'caramel'})
            barrier = threading.Barrier(8)

            def write(i):
                barrier.wait()
                for _ in range(25):
                    cache.set(key, {'i': i})

            out = io.StringIO()
            with redirect_stdout(out), ThreadPoolExecutor(max_workers=8) as pool:
                list(pool.map(write, range(8)))
            self.assertNotIn('cache write failed', out.getvalue())
            self.assertIn(cache.get(key)['i'], range(8))
            self.assertEqual(list((Path(tmp) / 'kw').rglob('*.tmp')), [])


if __name__ == '__main__':
    unittest.main()
