"""Emit staged, deduplicated read manifests; never concatenate the entire vault."""
from pathlib import Path
import argparse,hashlib,json,sys
from vault import ROOT,Store,read,selected_ids,json_text,safe_path
from find import find
from dependencies import resolve
from find_style import lookup
WORKFLOWS={'find-component':'guides/Finding Components - Navigation Guide.md','build-page':'guides/Component First Development - Agent Workflow.md','add-component':'governance/Adding and Improving Components - Contribution Guide.md','modify-theme':'themes/Fonts Colors and CSS - Customization Cookbook.md','validate-ui':'guides/Component and Platform Verification - Guide.md','adapt-platform':'guides/Platform and Design Vaults - Agent Workflow.md'}

def plan(ids=(),query=None,stage='planning',workflow='build-page',manifest=None,style=None,platform=None,root=ROOT):
    if stage not in ('discovery','planning','implementation','verification'):raise ValueError('Unknown stage')
    if workflow not in WORKFLOWS:raise ValueError('Unknown workflow')
    store=Store(root);ids=list(ids);files=[];missing=[];external=[]
    if manifest:
        if manifest.get('designSystem')!=read('design-system.config.json',root)['id'] or manifest.get('designSystemVersion')!=read('design-system.config.json',root)['version']:raise ValueError('Manifest does not match selected design-system version')
        ids+=selected_ids(manifest);platform=platform or manifest.get('platform')
        external=manifest.get('platformVault',{})
    matches=find(query,store) if query else []
    if query and not matches:return {'stage':stage,'workflow':workflow,'decision':'missing; choose an adapter or propose a new contract','matches':[],'ids':[],'files':[],'metadataRead':store.opened}
    if len(matches)>1:return {'stage':stage,'workflow':workflow,'decision':'ambiguous; select an exact ID','matches':matches,'ids':[],'files':[],'metadataRead':store.opened}
    ids=list(dict.fromkeys(ids+[m['id'] for m in matches]))
    for id in ids:
        if id not in store.byid:raise ValueError('Unknown ID: '+id)
    if stage=='discovery':return {'stage':stage,'workflow':workflow,'decision':'found' if ids else 'choose IDs','matches':matches or [store.byid[id] for id in ids if id in store.byid],'ids':ids,'files':[],'metadataRead':store.opened}
    files.append(WORKFLOWS[workflow])
    resolved=store.closure(ids)
    if workflow!='modify-theme' and ids:
        files+=['guides/Universal Component Contract - Guide.md']+[store.get(id)['doc'] for id in resolved]
    if workflow=='add-component':files+=['governance/Component Documentation - Authoring Template.md','governance/Design System Status and Roadmap.md']
    if workflow=='modify-theme':
        files+=['tokens/Design Tokens - Guide.md','guides/Client Tenants - Architecture.md']
        if style:files+=lookup(style,root=root)['sources']
    if workflow=='adapt-platform':
        files+=['adapters/Platform Adapters - Overview.md','governance/Design System Status and Roadmap.md']
        if platform:
            facts=manifest or {}
            def filled(value):return isinstance(value,str) and bool(value.strip()) and not value.strip().upper().startswith(('REQUIRED','REPLACE'))
            if not filled(facts.get('platformVersion')):missing.append('platform version')
            if not filled(facts.get('surface')):missing.append('surface')
            vault=facts.get('platformVault',{})
            if not isinstance(vault,dict) or not filled(vault.get('path')) or not vault.get('notes') or not all(filled(note) for note in vault['notes']):missing.append('linked platform-vault notes')
            adapters={'shopify':'adapters/shopify-theme/Shopify Storefront Theme - Adapter.md','wordpress':'adapters/wordpress-block-theme/WordPress and WooCommerce - Adapter.md','odoo':'adapters/odoo/Odoo Website and Web Client - Adapter.md','react':'adapters/react/React - Adapter.md'}
            if platform not in adapters:missing.append('Unspecified/unsupported platform: '+str(platform))
            elif (root/adapters[platform]).exists():files.append(adapters[platform])
            else:missing.append('Read the adapter router for the selected platform surface')
        else:missing+=['platform','platform version','surface','linked platform-vault notes']
    if stage=='implementation':
        files += [store.get(id)[k] for id in resolved for k in ('html','css','js') if store.get(id).get(k)]
        cfg=read('tokens/design-tokens.build.json',root);files+=['tokens/design-tokens.build.json',*cfg['base']]
        theme=(manifest or {}).get('theme',{});brand=theme.get('brand','agency-default');mode=theme.get('mode','light');density=theme.get('density','comfortable')
        if brand not in cfg['themes'] or mode not in cfg['themes'][brand]:raise ValueError('Unknown brand/mode')
        files += [cfg['themes'][brand]['light']]
        if mode=='dark':files += [cfg['themes']['agency-default']['dark'],cfg['themes'][brand]['dark']]
        if density in cfg['densities']:files.append(cfg['densities'][density])
        elif density!='comfortable':raise ValueError('Unknown density')
    if stage=='verification' or workflow=='validate-ui':files+=['guides/Component and Platform Verification - Guide.md','governance/Design System Status and Roadmap.md']
    files=list(dict.fromkeys(files))
    for path in files:
        if not safe_path(path,root).is_file():raise ValueError('Missing planned source: '+path)
    return {'stage':stage,'workflow':workflow,'decision':'ready' if not missing else 'resolve missing runtime facts','ids':ids,'resolved':resolved,'files':files,'metadataRead':store.opened,'missing':missing,'externalPlatformNotes':external,'verification':['python3 tools/build.py','python3 tools/validate.py','targeted browser and actual platform checks when applicable']}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--id',action='append',default=[]);p.add_argument('--query');p.add_argument('--stage',choices=['discovery','planning','implementation','verification'],default='planning');p.add_argument('--workflow',choices=WORKFLOWS,default='build-page');p.add_argument('--manifest',type=Path);p.add_argument('--platform');p.add_argument('--style');p.add_argument('--files',action='store_true');p.add_argument('--cache',type=Path);p.add_argument('--write-cache',action='store_true');a=p.parse_args()
    data=plan(a.id,a.query,a.stage,a.workflow,json.loads(a.manifest.read_text()) if a.manifest else None,a.style,a.platform)
    cache=json.loads(a.cache.read_text()) if a.cache and a.cache.exists() else {};records=[];load=[]
    for path in data['files']:
        blob=(ROOT/path).read_bytes();sha=hashlib.sha256(blob).hexdigest();cached=cache.get(path)==sha;records.append({'path':path,'sha256':sha,'cached':cached});cache[path]=sha
        if not cached:load.append(path)
    if a.write_cache:
        if not a.cache:raise ValueError('--write-cache requires --cache')
        if not a.cache.resolve().is_relative_to(Path('/tmp').resolve()) and a.cache.resolve().is_relative_to(ROOT):raise ValueError('Keep read caches outside the shared vault')
        a.cache.parent.mkdir(parents=True,exist_ok=True);a.cache.write_text(json_text(cache))
    data['readRecords']=records;data['load']=load
    print('\n'.join(load) if a.files else json_text(data,True),end='\n' if a.files else '')
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError,TypeError) as error:sys.exit(str(error))
