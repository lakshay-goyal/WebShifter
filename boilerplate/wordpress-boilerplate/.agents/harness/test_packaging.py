import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HERE=Path(__file__).parent
REPO=HERE.parents[1]
# WordPress exports through bin/agency.mjs scaffold, which runs export_policy.py --check-tree on the copy.
WP_SCAFFOLD=(REPO/'bin/agency.mjs').is_file() and (REPO/'agency.config.json').is_file() and shutil.which('bun') is not None
# Paths the scaffold writes after its export check: git history, fresh client context, the local .env and Python caches.
WP_EXPECTED_PRIVATE={'.git','context','.env'}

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

    def test_wordpress_export_policy_keeps_reviewed_roots_and_blocks_private_files(self):
        policy=load('export_policy')
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            files={'modules/demo/demo.php':'<?php','wordpress/themes/agency-block-theme/theme.json':'{}','bin/agency.mjs':'','AGENTS.md':'# a',
                   'shopify-vault/note.md':'not a WordPress root','wordpress/site/web/app/uploads/photo.jpg':'x','.env':'SECRET=1',
                   'config/credentials.json':'{}','modules/demo/dump.sql':'x','modules/demo/leak.txt':'token '+'ghp_'+'A'*36}
            for rel,body in files.items():
                (root/rel).parent.mkdir(parents=True,exist_ok=True);(root/rel).write_text(body)
            (root/'modules/demo/alias').symlink_to(root/'.env')
            plan=policy.export_plan(root,'wordpress')
            self.assertEqual(sorted(plan['files']),['AGENTS.md','bin/agency.mjs','modules/demo/demo.php','wordpress/themes/agency-block-theme/theme.json'])
            reasons={item['path']:item['reason'] for item in plan['excluded']}
            self.assertEqual(reasons['shopify-vault/note.md'],'outside reviewed first-party export roots')
            self.assertEqual(reasons['.env'],'environment file or backup');self.assertEqual(reasons['modules/demo/alias'],'symlink alias')
            self.assertIn('config/credentials.json',reasons);self.assertIn('modules/demo/dump.sql',reasons)
            self.assertEqual(reasons['wordpress/site/web/app/uploads'],'private or generated directory')
            self.assertEqual(plan['blocked'],[{'path':'modules/demo/leak.txt','reasons':['GitHub private token']}])
            self.assertNotIn('ghp_',json.dumps(policy.public_manifest(plan)))

    @unittest.skipUnless(WP_SCAFFOLD,'WordPress boilerplate with bun only')
    def test_wordpress_scaffold_exports_a_clean_tree(self):
        policy=load('export_policy')
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)/'client'
            run=lambda *args: subprocess.run(['bun','bin/agency.mjs',*args],cwd=REPO,capture_output=True,text=True,timeout=300,env={**os.environ,'NO_COLOR':'1'})
            done=run('scaffold','--config','agency.config.json','--out',str(out))
            self.assertEqual(done.returncode,0,done.stdout[-2000:]+done.stderr[-2000:])
            self.assertTrue((out/'.agents/harness/export_policy.py').is_file(),'scaffold must ship the export policy it runs')
            blocked={item['path'] for item in policy.check_tree(out)}
            unexpected={p for p in blocked if p not in WP_EXPECTED_PRIVATE and not p.endswith('__pycache__')}
            self.assertEqual(unexpected,set())
            self.assertEqual(sorted(line.split('=')[0] for line in (out/'.env').read_text().split()),['AGENCY_HTTP_PORT','AGENCY_MAIL_PORT','AGENCY_SMTP_PORT','COMPOSE_PROJECT_NAME'])
            config=json.loads((REPO/'agency.config.json').read_text())
            self.assertEqual(json.loads((out/'context/project.json').read_text())['client_id'],config['name'])
            self.assertTrue((out/'context/knowledge/index.json').is_file())
            leak=out/'modules/planted-leak.txt';leak.write_text('token '+'ghp_'+'B'*36)
            self.assertIn({'path':'modules/planted-leak.txt','reasons':['GitHub private token']},policy.check_tree(out))
            again=run('scaffold','--config','agency.config.json','--out',str(out))
            self.assertNotEqual(again.returncode,0,'scaffold must refuse a non-empty destination')

if __name__=='__main__': unittest.main()
