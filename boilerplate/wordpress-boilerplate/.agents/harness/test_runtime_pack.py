import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest

HERE=Path(__file__).parent

def load():
    spec=importlib.util.spec_from_file_location('runtime_pack',HERE/'runtime_pack.py'); m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def put(root,path,content):
    p=root/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(content);return p

class RuntimePackTests(unittest.TestCase):
    def test_parity_reports_different_shared_code(self):
        pack=load()
        with tempfile.TemporaryDirectory() as d:
            a=Path(d)/'a';b=Path(d)/'b'
            for root in [a,b]:
                put(root,'.agents/harness/version.json',json.dumps({'version':'2.0.0','shared_files':['cli.py']}));put(root,'.agents/harness/cli.py','same')
            self.assertTrue(pack.parity(a,b)['passed'])
            put(b,'.agents/harness/cli.py','different')
            self.assertEqual(pack.parity(a,b)['different'],['cli.py'])

    def test_upgrade_preserves_modified_client_tool_and_can_apply_clean_update(self):
        pack=load()
        with tempfile.TemporaryDirectory() as d:
            source=Path(d)/'template';client=Path(d)/'client'
            for root in [source,client]:
                put(root,'.agents/harness/version.json','{"version":"2.0.0","shared_files":[]}')
                put(root,'.agents/harness/cli.py','old')
            put(client,'context/project.json','{"platform":"shopify","client_id":"pilot"}')
            baseline={'.agents/harness/cli.py':pack.sha(client/'.agents/harness/cli.py'),'.agents/harness/version.json':pack.sha(client/'.agents/harness/version.json')}
            put(client,'context/template-export.json',json.dumps({'files':baseline}))
            put(source,'.agents/harness/cli.py','new')
            put(client,'.agents/harness/cli.py','client change')
            result=pack.upgrade(source,client,False);self.assertTrue(result['conflicts'])
            with self.assertRaisesRegex(ValueError,'conflict'):pack.upgrade(source,client,True)
            self.assertEqual((client/'.agents/harness/cli.py').read_text(),'client change')
            put(client,'.agents/harness/cli.py','old')
            result=pack.upgrade(source,client,True)
            self.assertEqual((client/'.agents/harness/cli.py').read_text(),'new')
            self.assertEqual((client/result['backup']/'.agents/harness/cli.py').read_text(),'old')
            self.assertFalse(pack.upgrade(source,client,False)['changes'])

    def test_upgrade_leaves_client_exemplars_alone(self):
        # create-client.sh adds .agents/harness/exemplars/ after the export baseline; upgrades never touch it.
        pack=load()
        with tempfile.TemporaryDirectory() as d:
            source=Path(d)/'template';client=Path(d)/'client'
            for root in [source,client]:put(root,'.agents/harness/version.json','{"version":"2.0.0","shared_files":[]}')
            put(client,'context/project.json','{"platform":"shopify","client_id":"pilot"}')
            put(client,'context/template-export.json',json.dumps({'files':{'.agents/harness/version.json':pack.sha(client/'.agents/harness/version.json')}}))
            put(client,'.agents/harness/exemplars/a.jpg','image');put(client,'.agents/harness/exemplars/README.md','private')
            put(source,'.agents/harness/exemplars/b.jpg','other')
            result=pack.upgrade(source,client,True)
            self.assertFalse(result['conflicts']);self.assertFalse(result['changes'])
            self.assertTrue((client/'.agents/harness/exemplars/a.jpg').is_file());self.assertFalse((client/'.agents/harness/exemplars/b.jpg').exists())

if __name__=='__main__':unittest.main()
