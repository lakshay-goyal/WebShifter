import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
spec = importlib.util.spec_from_file_location('inventory', Path(__file__).with_name('inventory.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class InventoryTests(unittest.TestCase):
    def test_untracked_source_and_private_exclusion(self):
        with tempfile.TemporaryDirectory() as d:
            r=Path(d); (r/'apps/ui').mkdir(parents=True)
            (r/'apps/ui/new.tsx').write_text('export const Hero = () => null;')
            (r/'apps/ui/.env').write_text('SECRET=value')
            (r/'apps/ui/node_modules').mkdir(); (r/'apps/ui/node_modules/private.ts').write_text('secret')
            (r/'context').mkdir(); (r/'context/private.json').write_text('{}')
            first=m.scan(r)
            names=m.build(r)['source-index.json']['files']
            self.assertEqual(list(names), ['apps/ui/new.tsx'])
            (r/'apps/ui/new.tsx').write_text('export const Hero = () => 1;')
            self.assertNotEqual(first['source_fingerprint'], m.build(r)['index.json']['source_fingerprint'])
            (r/'apps/ui/new.tsx').unlink()
            self.assertEqual(m.build(r)['source-index.json']['files'], {})

    def test_manifest_props_and_determinism(self):
        with tempfile.TemporaryDirectory() as d:
            r=Path(d); (r/'agency.config.json').write_text('{}')
            (r/'modules').mkdir()
            (r/'modules/route.php').write_text("<?php register_rest_route('agency/v1', '/test', []);")
            p=r/'modules/components/components/banner'; p.mkdir(parents=True)
            (p/'component.json').write_text(json.dumps({'id':'banner','props':[{'name':'tone','type':'string'}]}))
            a=m.build(r); m.scan(r); b=m.build(r)
            self.assertEqual(a,b)
            for name, record in a.items():
                self.assertEqual(record, json.loads((r/'context/knowledge'/name).read_text()))
            self.assertEqual(a['components.json']['components'][0]['props'][0]['name'],'tone')
            self.assertEqual(a['index.json']['platform'],'wordpress')

    def test_symlinks_not_followed(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as outside:
            r=Path(d); (r/'apps').mkdir(); p=Path(outside)/'secret.ts'; p.write_text('secret')
            (r/'apps/leak.ts').symlink_to(p)
            self.assertEqual(m.source_files(r),[])

if __name__ == '__main__': unittest.main()
