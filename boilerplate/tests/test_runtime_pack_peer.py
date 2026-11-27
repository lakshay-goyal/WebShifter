"""The two boilerplates keep every shared harness file byte-identical (version.json shared_files).

Run: python3 -m unittest discover -s boilerplate/tests
"""
import json
from pathlib import Path
import subprocess
import sys
import unittest

BOILERPLATE = Path(__file__).resolve().parents[1]
ROOTS = {name: BOILERPLATE / (name + '-boilerplate') for name in ('shopify', 'wordpress')}


class RuntimePackPeerTests(unittest.TestCase):
    def check(self, root, peer):
        script = root / '.agents/harness/runtime_pack.py'
        proc = subprocess.run([sys.executable, str(script), '--root', str(root), '--check-peer', str(peer)], capture_output=True, text=True, timeout=120)
        result = json.loads(proc.stdout)
        self.assertEqual((proc.returncode, result.get('different')), (0, []), proc.stdout + proc.stderr)

    def test_check_peer_passes_in_both_directions(self):
        self.check(ROOTS['shopify'], ROOTS['wordpress'])
        self.check(ROOTS['wordpress'], ROOTS['shopify'])

    def test_shared_list_covers_assets_and_excludes_per_platform_files(self):
        for name, root in ROOTS.items():
            with self.subTest(platform=name):
                version = json.loads((root / '.agents/harness/version.json').read_text())
                shared = version['shared_files']
                self.assertIn('assets.py', shared)
                self.assertNotIn('context-budget.json', shared)  # budgets are per platform
                self.assertEqual(len(shared), len(set(shared)))
                self.assertIn('theme_baseline_sha256', version)
                self.assertIn('starter_baseline_sha256', version)


if __name__ == '__main__':
    unittest.main()
