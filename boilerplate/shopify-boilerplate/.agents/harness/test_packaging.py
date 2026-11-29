import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest

HERE=Path(__file__).parent

def load(name):
    spec=importlib.util.spec_from_file_location(name,HERE/(name+'.py'));m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

class PackagingTests(unittest.TestCase):
    def test_codex_runner_writes_an_idempotent_agents_md_block(self):
        install=load('install_skills')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for name in ['ecom-test','seo-audit','seo-fix']:
                (root/'.agents/skills'/name).mkdir(parents=True);(root/'.agents/skills'/name/'SKILL.md').write_text('---\nname: '+name+'\n---\n')
            (root/'.agents/harness').mkdir();(root/'AGENTS.md').write_text('# Agents\n\nKeep me.\n')
            self.assertEqual(install.install(root,'codex',check=True),3)
            self.assertEqual((root/'AGENTS.md').read_text(),'# Agents\n\nKeep me.\n')
            self.assertEqual(install.install(root,'codex'),3)
            first=(root/'AGENTS.md').read_text()
            self.assertTrue(first.startswith('# Agents\n\nKeep me.\n'))
            self.assertEqual(first.count(install.BEGIN),1)
            self.assertIn('`seo-audit`',first);self.assertIn('`seo-fix`',first)
            self.assertEqual(install.install(root,'codex'),3)
            self.assertEqual((root/'AGENTS.md').read_text(),first)
            self.assertEqual(install.install(root,'all'),9)
            self.assertTrue((root/'.claude/skills/seo-audit/SKILL.md').is_file());self.assertTrue((root/'.opencode/skills/seo-fix/SKILL.md').is_file())
            self.assertEqual((root/'AGENTS.md').read_text(),first)

    def test_runner_links_resolve_and_preserve_existing(self):
        install=load('install_skills')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d); skill=root/'.agents/skills/ecom-test';skill.mkdir(parents=True)
            (skill/'SKILL.md').write_text('[contract](../../harness/CONTRACT.md)')
            (root/'.agents/harness').mkdir();(root/'.agents/harness/CONTRACT.md').write_text('contract')
            self.assertEqual(install.install(root,'claude'),1)
            self.assertEqual((root/'.claude/skills/ecom-test/../../harness/CONTRACT.md').read_text(),'contract')
            self.assertEqual(install.install(root,'claude'),1)
            path=root/'.opencode/skills/ecom-test';path.mkdir(parents=True)
            (path/'mine.md').write_text('preserve')
            with self.assertRaises(ValueError): install.install(root,'opencode')
            self.assertEqual((path/'mine.md').read_text(),'preserve')

    @unittest.skipUnless((HERE/'scaffold.py').exists(),'Shopify scaffold only')
    def test_scaffold_separates_identity_secrets_and_destination(self):
        sc=load('scaffold')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)/'template'; out=Path(d)/'client'
            h=root/'.agents/harness';h.mkdir(parents=True)
            for name in ['cli.py','inventory.py','export_policy.py']: shutil.copy(HERE/name,h/name)
            (root/'package.json').write_text('{"name":"test"}')
            (root/'.env').write_text('PRIVATE')
            (root/'.env.example').write_text('VAR=')
            (root/'context').mkdir();(root/'context/private.md').write_text('PRIVATE')
            (root/'linked').symlink_to(root/'.env')
            sc.scaffold(root,out,'acme')
            self.assertFalse((out/'.env').exists());self.assertTrue((out/'.env.example').exists())
            self.assertFalse((out/'context/private.md').exists());self.assertFalse((out/'linked').exists())
            import json
            self.assertEqual(json.loads((out/'context/project.json').read_text())['client_id'],'acme')
            self.assertTrue((out/'context/knowledge/index.json').exists())
            with self.assertRaises(ValueError): sc.scaffold(root,out,'other')
            self.assertEqual(json.loads((out/'context/project.json').read_text())['client_id'],'acme')
            with self.assertRaises(ValueError): sc.scaffold(root,root/'nested','other')

if __name__=='__main__': unittest.main()
