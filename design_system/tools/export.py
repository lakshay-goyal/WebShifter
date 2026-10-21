"""Export selected reference anatomy and its dependency closure; never install/deploy."""
from pathlib import Path
import argparse, hashlib, json, re, shutil, sys, subprocess, tempfile
from vault import Store, selected_ids
from dependencies import resolve
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest',type=Path);parser.add_argument('--out',type=Path);parser.add_argument('--id',action='append',default=[]);parser.add_argument('--mode',choices=['export','summary','graph','selected-files'],default='export')
    args=parser.parse_args();catalog=json.loads((ROOT/'design-system.catalog.json').read_text());manifest=json.loads(args.manifest.read_text()) if args.manifest else {'designSystem':catalog['id'],'designSystemVersion':catalog['version']}
    requested=args.id+(selected_ids(manifest) if args.manifest else [])
    if not requested:raise ValueError('Provide --id or --manifest')
    if manifest.get('designSystem')!=catalog['id']:raise ValueError('Design system ID does not match')
    if manifest.get('designSystemVersion')!=catalog['version']:raise ValueError('Pinned version does not match this source checkout')
    data=resolve(requested)
    if args.mode!='export':
        if args.mode=='selected-files':print('\n'.join(data['files']))
        elif args.mode=='graph':print(json.dumps(data['edges'],separators=(',',':')))
        else:print(json.dumps({k:data[k] for k in ('requested','resolved','contracts')},separators=(',',':')))
        return
    if not args.out:raise ValueError('--out is required for source export')
    out=args.out.resolve()
    if out==ROOT or ROOT in out.parents:raise ValueError('Export outside the central vault to avoid accidental source edits')
    if out.exists() and any(out.iterdir()):raise ValueError('Output must be new or empty; preserve local customizations')
    store=Store();byid={id:store.get(id) for id in data['resolved']};selected=data['resolved']
    # Validate every input before writing the export.
    fragments={};sources={};styles=[];scripts={}
    for id in selected:
        e=byid[id];text=(ROOT/e['html']).read_text()
        match=re.search(r'data-reference>\s*(.*?)\s*</section>\s*<p class="ss-demo-note">',text,re.S)
        if not match:raise ValueError('Missing export boundary: '+id)
        fragments[id]=re.sub(r'(?:\.\./)+assets/product-placeholder\.svg','../assets/product-placeholder.svg',match[1])
        if e.get('css'):styles.append(e['css'])
        if e.get('js'):scripts[id]=e['js']
        for key in ('doc','html','css','js','metadata'):
            if e.get(key):sources[e[key]]=sha(ROOT/e[key])
    for path in ['package-lock.json','assets/tailwind.css','tools/build.py','tools/export.py','tools/vault.py','tools/dependencies.py','agent-index.json','design-system.config.json']:sources[path]=sha(ROOT/path)
    css_sources=['assets/design-tokens.generated.css','assets/foundation-styles.css',*styles]
    for p in css_sources:sources[p]=sha(ROOT/p)
    for path in ['tokens/design-tokens.build.json','tokens/primitive-design.tokens.json','tokens/semantic-design.tokens.json','tokens/component-design.tokens.json','tokens/resolved-design-tokens.generated.json',*['themes/'+str(p.relative_to(ROOT/'themes')) for p in (ROOT/'themes').rglob('*.tokens.json')]]:sources[path]=sha(ROOT/path)
    out.mkdir(parents=True,exist_ok=True)
    for folder in ('css','html','js','assets'): (out/folder).mkdir()
    tailwind_source='@layer theme, base, components, utilities;\n@import "'+str(ROOT/'node_modules/tailwindcss/theme.css')+'" layer(theme);\n@import "'+str(ROOT/'node_modules/tailwindcss/utilities.css')+'" layer(utilities);\n'
    tailwind_source+='\n'.join((ROOT/p).read_text() for p in css_sources)
    tailwind_source+='\n@source "'+str(out/'html')+'";\n'
    (out/'css/source.tailwind.css').write_text(tailwind_source)
    # Populate fragments before compilation so utility scanning sees selected HTML.
    for id,text in fragments.items():(out/'html'/f'{id}.html').write_text(text+'\n')
    subprocess.run([str(ROOT/'node_modules/.bin/tailwindcss'),'-i',str(out/'css/source.tailwind.css'),'-o',str(out/'css/system.css')],cwd=ROOT,check=True,stdout=subprocess.DEVNULL)
    # Portable editable source imports: consumers install the same pinned toolchain.
    portable=tailwind_source.replace(str(ROOT/'node_modules/tailwindcss/'),'tailwindcss/').replace(str(out/'html'),'../html')
    (out/'css/source.tailwind.css').write_text(portable)
    for id,text in fragments.items():(out/'html'/f'{id}.html').write_text(text+'\n')
    for id,path in scripts.items():shutil.copyfile(ROOT/path,out/'js'/f'{id}.js')
    shutil.copyfile(ROOT/'assets/product-placeholder.svg',out/'assets/product-placeholder.svg')
    shutil.copyfile(ROOT/'tokens/resolved-design-tokens.generated.json',out/'tokens.snapshot.json')
    adoption={'schemaVersion':1,'system':catalog['id'],'version':catalog['version'],'requested':requested,'resolved':selected,'theme':manifest.get('theme',{}),'sourceHashes':sources,'sourceLocations':{id:{k:byid[id][k] for k in ('doc','html','css','js') if byid[id].get(k)} for id in selected},'tenant':manifest.get('tenant',{}),'toolchain':{'tailwindcss':'4.1.14'},'localCustomizations':manifest.get('localCustomizations',[]),'note':'Reference export; platform acceptance required. Do not overwrite local source during upgrades.'}
    (out/'adoption-manifest.json').write_text(json.dumps(adoption,indent=2)+'\n')
    (out/'README.md').write_text('''# Selected reference export

Load css/system.css once, then translate html fragments into reusable platform-native units. Select the theme on the document root using data-brand, data-mode and data-density. Sample HTML includes illustrative data, IDs, URLs and local sample imagery: replace them before production.

The fragments are separate references, not one page. Combining them requires unique IDs and coordinated behavior. JavaScript assumes markup exists and demonstrates one instance: adapt lifecycle, initialize once and dispose listeners in your runtime. Dialog and drawer share an initializer: do not run both against the same triggers. Pattern fragments include child markup, so use child fragments as component source rather than rendering duplicates.

Source hashes in adoption-manifest.json identify the central baseline for upgrade review. The token snapshot is a resolved reference, not a source to hand-edit. This export does not install a theme, implement authentication, submit a real form or mutate a real cart. Verify complete platform flows before use.
''')
    print(f'Exported {len(selected)} references to {out}')
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError,TypeError) as error:sys.exit(str(error))
