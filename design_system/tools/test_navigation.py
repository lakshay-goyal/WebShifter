"""Regression checks for selective retrieval, graph safety and source preservation."""
import copy,json,subprocess,tempfile,unittest
from pathlib import Path
from vault import ROOT,Store,order,source_catalog,selected_ids
from find import find,eligible
from context import plan
from dependencies import resolve,reverse
from find_style import lookup
import agent_assets
BASE='11cc2be9d83a5ba126f7ea9c2289315d44e607e0'
class Navigation(unittest.TestCase):
 def test_index_exact_alias_and_missing(self):
  store=Store()
  for query,id in [('button','button'),('popup','dialog'),('KPI','stat'),('site navigation','header')]:self.assertEqual([r['id'] for r in find(query,store)],[id])
  self.assertEqual(find('combobox',store),[]);self.assertEqual(store.opened,['agent-index.json']);self.assertLess((ROOT/'agent-index.json').stat().st_size,16*1024)
 def test_page_closure_and_shared_export_engine(self):
  manifest={'templates':['product-page'],'components':['button'],'patterns':['purchase-panel']};ids=selected_ids(manifest);result=resolve(ids)
  self.assertEqual(len(result['resolved']),23);self.assertEqual(len(set(result['files'])),len(result['files']))
  self.assertIn('product-page',reverse(['button']))
  data=json.loads(subprocess.check_output(['python3','tools/export.py','--id','product-page','--mode','summary'],cwd=ROOT));self.assertEqual(data['resolved'],Store().closure(['product-page']))
 def test_template_export_and_version_guard(self):
  with tempfile.TemporaryDirectory() as folder:
   out=Path(folder)/'export'
   subprocess.run(['python3','tools/export.py','--id','product-page','--out',str(out)],cwd=ROOT,check=True,capture_output=True)
   adoption=json.loads((out/'adoption-manifest.json').read_text());self.assertEqual(len(adoption['resolved']),23);self.assertTrue((out/'html/product-page.html').is_file());self.assertIn('tools/vault.py',adoption['sourceHashes'])
   repeat=subprocess.run(['python3','tools/export.py','--id','product-page','--out',str(out)],cwd=ROOT,capture_output=True);self.assertNotEqual(repeat.returncode,0)
   manifest=Path(folder)/'bad.json';manifest.write_text(json.dumps({'designSystem':'wrong','designSystemVersion':'0.2.1','templates':['product-page']}))
   bad=subprocess.run(['python3','tools/export.py','--manifest',str(manifest),'--mode','summary'],cwd=ROOT,capture_output=True);self.assertNotEqual(bad.returncode,0)
 def test_context_cache(self):
  with tempfile.TemporaryDirectory() as folder:
   cache=Path(folder)/'reads.json'
   command=['python3','tools/context.py','--id','button','--cache',str(cache),'--write-cache']
   first=json.loads(subprocess.check_output(command,cwd=ROOT));second=json.loads(subprocess.check_output(command,cwd=ROOT))
   self.assertTrue(first['load']);self.assertEqual(second['load'],[]);self.assertTrue(all(r['cached'] for r in second['readRecords']))
 def test_bad_graph(self):
  graph={'a':{'dependencies':['b']},'b':{'dependencies':['a']}}
  with self.assertRaisesRegex(ValueError,'cycle'):order(['a'],graph.__getitem__)
  with self.assertRaisesRegex(ValueError,'Unknown'):Store().closure(['unknown-widget'])
  with self.assertRaisesRegex(ValueError,'Unknown'):plan(['unknown-widget'],stage='discovery')
 def test_stages(self):
  discovery=plan(query='popup',stage='discovery');self.assertEqual(discovery['files'],[]);self.assertEqual(discovery['metadataRead'],['agent-index.json'])
  planning=plan(['product-page']);self.assertFalse(any(p.endswith(('.css','.js','.html')) for p in planning['files']));self.assertEqual(planning['files'].count('guides/Universal Component Contract - Guide.md'),1)
  self.assertIn('patterns/commerce/purchase-panel/reference/purchase-panel.js',plan(['purchase-panel'],stage='implementation')['files'])
  self.assertEqual(plan(query='combobox')['ids'],[])
  for platform in ('react','odoo','shopify','wordpress'):
   data=plan(['button'],workflow='adapt-platform',platform=platform);self.assertTrue(any('/'+platform in p for p in data['files']));self.assertIn('surface',data['missing'])
  self.assertTrue(plan(['button'],workflow='adapt-platform',platform='Kumas')['missing'])
 def test_ownership_and_retrieval(self):
  for query,token in [('action color','semantic.color.action'),('control radius','semantic.radius.control'),('card padding','semantic.card.padding')]:self.assertEqual(lookup(query)['token'],token)
  self.assertIn('grid',[x['id'] for x in lookup('responsive grid')['owners']])
  self.assertIn('agency-default-dark.tokens.json',lookup('action color','agency-default','dark')['editHere'])
  for path in ('assets/design-system-bundle.generated.css','previews/qa/design-system-static-results.json','figma/import-library.js','design-system.catalog.json'):self.assertFalse(eligible(path,'source'))
  self.assertTrue(eligible('previews/qa/design-system-static-results.json','qa'));self.assertTrue(eligible('components/actions/button/reference/button.css','source'))
 def test_metadata_and_preservation(self):
  cat,_=source_catalog();before=json.loads(subprocess.check_output(['git','show','HEAD:./design-system.catalog.json'],cwd=ROOT));current={e['id']:e for e in cat['entries']}
  for entry in before['entries']:self.assertEqual(current[entry['id']],entry)
  for entry in before['entries']:
   for key in ('html','css','js'):
    if entry.get(key):self.assertEqual((ROOT/entry[key]).read_bytes(),subprocess.check_output(['git','show','HEAD:./'+entry[key]],cwd=ROOT),entry[key])
  self.assertEqual(agent_assets.freshness(),[])
 def test_figma_pending_contract(self):
  manifest=json.loads((ROOT/'figma/library.manifest.json').read_text());catalog=json.loads((ROOT/'design-system.catalog.json').read_text());ids={e['id'] for e in catalog['entries']}
  pending=set(manifest['pendingNative']);mapped={n['id']:n for n in manifest['nodes']}
  self.assertLessEqual(pending,ids);self.assertFalse(pending&set(mapped));self.assertEqual(set(mapped)|pending,ids)
  for node in mapped.values():self.assertTrue(node['nodeId'])
 def test_skills(self):
  skills=list((ROOT/'.agents/skills').glob('ss-*/SKILL.md'));self.assertEqual(len(skills),6)
  for skill in skills:
   text=skill.read_text();self.assertTrue(text.startswith('---\nname: '+skill.parent.name+'\ndescription: '));self.assertIn('AGENTS.md',text);self.assertLess(len(text.split()),300)
if __name__=='__main__':unittest.main()
