"""Validate vault references, metadata, tokens and baseline color pairings."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,unquote
from datetime import datetime, timezone
import collections, importlib.util, json, math, re, sys, hashlib
ROOT=Path(__file__).resolve().parents[1]
EXCLUDE={'node_modules','.git','.obsidian','__pycache__'}
def files(ext):return [p for p in ROOT.rglob('*'+ext) if not any(x in EXCLUDE for x in p.parts)]
class Document(HTMLParser):
    def __init__(self):super().__init__();self.ids=[];self.references=[];self.links=[];self.has_title=False;self.lang=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.append(a['id'])
        if tag=='title':self.has_title=True
        if tag=='html' and a.get('lang'):self.lang=True
        for attr in ('for','aria-labelledby','aria-describedby','aria-controls'):
            if a.get(attr):self.references.extend(a[attr].split())
        for attr in ('href','src'):
            if a.get(attr):self.links.append(a[attr])

def main():
    errors=[];checks=collections.Counter();catalog=json.loads((ROOT/'design-system.catalog.json').read_text());entries=catalog['entries'];byid={e['id']:e for e in entries}
    import agent_assets
    try:
        errors.extend(agent_assets.freshness())
        checks['generated_navigation_artifacts']=len(agent_assets.outputs())
    except (ValueError,KeyError,TypeError,OSError) as error:errors.append('Authoring metadata: '+str(error))
    labels=collections.defaultdict(list)
    for p in files('.md'):
        rel=p.relative_to(ROOT)
        if p.name=='SKILL.md' and len(rel.parts)==4 and rel.parts[:2]==('.agents','skills'):continue
        labels[p.stem.casefold()].append(str(rel))
    for label,paths in labels.items():
        if len(paths)>1:errors.append('Ambiguous graph label: '+label+' in '+', '.join(paths))
    checks['unique_graph_labels']=len(labels)
    if len(byid)!=len(entries):errors.append('Duplicate catalog ID')
    if catalog['version']!=json.loads((ROOT/'package.json').read_text())['version']:errors.append('Package/catalog version mismatch')
    def checklink(source,target):
        parts=urlsplit(target)
        if parts.scheme or parts.netloc or not parts.path or parts.path.startswith('/'):return
        path=(source.parent/unquote(parts.path)).resolve()
        checks['local_links']+=1
        if not path.exists():errors.append(f'{source.relative_to(ROOT)}: missing {target}')
    for p in files('.md'):
        content=re.sub(r'```.*?```','',(p.read_text()),flags=re.S)
        for link in re.findall(r'!?\[[^\]]*\]\(([^)]+)\)',content):checklink(p,link.strip('<>'))
        if p.read_text().startswith('---\n') and '\n---\n' not in p.read_text()[4:]:errors.append(str(p)+': malformed frontmatter')
        checks['markdown_notes']+=1
    for p in files('.html'):
        doc=Document();doc.feed(p.read_text());checks['html_references']+=1
        duplicates=[k for k,v in collections.Counter(doc.ids).items() if v>1]
        if duplicates:errors.append(str(p.relative_to(ROOT))+': duplicate IDs '+str(duplicates))
        if not doc.has_title or not doc.lang:errors.append(str(p.relative_to(ROOT))+': missing title/lang')
        for ref in doc.references:
            if ref not in doc.ids:errors.append(str(p.relative_to(ROOT))+': missing ID reference '+ref)
        for link in doc.links:checklink(p,link)
    visited=set();visiting=set()
    def visit(id):
        if id not in byid:errors.append('Unknown dependency: '+id);return
        if id in visiting:errors.append('Dependency cycle: '+id);return
        if id in visited:return
        visiting.add(id)
        for dep in byid[id]['dependencies']:visit(dep)
        visiting.remove(id);visited.add(id)
    for e in entries:
        visit(e['id'])
        for key in ('doc','html','css','js','metadata'):
            if e.get(key) and not (ROOT/e[key]).is_file():errors.append(e['id']+': missing '+key)
        metadata=ROOT/e['metadata']
        if not metadata.exists():errors.append(e['id']+': missing metadata');continue
        data=json.loads(metadata.read_text())
        for key,val in e.items():
            if data.get(key)!=val:errors.append(e['id']+': metadata mismatch '+key)
    for profile in catalog.get('profiles',{}).values():
        ids=profile['resolved']
        if len(ids)!=len(set(ids)) or set(ids)-set(byid):errors.append('Invalid profile IDs')
    if catalog.get('profiles'):
        core=set(catalog['profiles']['ecommerce']['resolved']);optional=set(catalog['profiles']['optional']['resolved'])
        if core&optional or core|optional!=set(byid):errors.append('Profile partition mismatch')
        for id in core:
            if set(byid[id]['dependencies'])-core:errors.append('Core dependency outside profile: '+id)
    themes_cfg=json.loads((ROOT/'tokens/design-tokens.build.json').read_text())['themes']
    for path in sorted((ROOT/'archetypes').glob('*/archetype.json')):
        a=json.loads(path.read_text());rel=str(path.relative_to(ROOT));checks['archetypes']+=1
        for key in ('id','title','summary','industries','tokenPreset','pages','imagery','copy','references'):
            if key not in a:errors.append(rel+': missing '+key)
        if a.get('tokenPreset',{}).get('theme') not in themes_cfg:errors.append(rel+': unknown preset theme '+str(a.get('tokenPreset',{}).get('theme')))
        for page,sections in a.get('pages',{}).items():
            for section in sections:
                for use in section.get('uses',[]):
                    if not use.startswith('bespoke:') and use not in byid:errors.append(f'{rel}: {page}/{section.get("id")} uses unknown ID {use}')
        if len(a.get('references',[]))<2:errors.append(rel+': needs at least two reference URLs')
    registry=json.loads((ROOT/'registry/component-source-registry.generated.json').read_text())
    if registry['systemVersion']!=catalog['version'] or {x['id'] for x in registry['items']}!=set(byid):errors.append('Registry is stale')
    expected_registry={'format':'starter-shifter-source-registry-1','systemVersion':catalog['version'],'items':[{'id':e['id'],'type':e['kind'],'dependencies':e['dependencies'],'files':[e[k] for k in ('doc','html','css','js','metadata') if e.get(k)],'status':e['status']} for e in entries]}
    if registry!=expected_registry:errors.append('Registry content is stale')
    cfg=json.loads((ROOT/'tokens/design-tokens.build.json').read_text())
    expected_browser='/* GENERATED */\nwindow.SS_CATALOG = '+json.dumps({'entries':entries,'brands':list(cfg['themes']),'profiles':catalog['profiles']},indent=2)+';\n'
    if (ROOT/'previews/component-catalog.generated.js').read_text()!=expected_browser:errors.append('Browser catalog content is stale')
    figma_path=ROOT/'figma/library.manifest.json'
    if figma_path.exists():
        fm=json.loads(figma_path.read_text());nodes=fm['nodes'];fn={n['id']:n for n in nodes};pending=set(fm.get('pendingNative',[]))
        if len(fn)!=len(nodes):errors.append('Duplicate Figma node mapping')
        if set(fn)-set(byid):errors.append('Figma mapping for unknown IDs: '+', '.join(sorted(set(fn)-set(byid))))
        if pending-set(byid):errors.append('Figma pending entry for unknown IDs: '+', '.join(sorted(pending-set(byid))))
        if set(fn)&pending:errors.append('Figma ID both mapped and pending: '+', '.join(sorted(set(fn)&pending)))
        for id,n in fn.items():
            if not isinstance(n.get('nodeId'),str) or not n['nodeId'].strip():errors.append('Figma node ID missing: '+id)
            if byid[id].get('figma',{}).get('nodeId')!=n['nodeId']:errors.append('Figma node mismatch: '+id)
        for id,e in byid.items():
            mapped=e.get('figma',{}).get('nodeId')
            if mapped and id not in fn:errors.append('Figma mapping missing: '+id)
            if not mapped and id not in pending:errors.append('Figma mapping or pending entry required: '+id)
        if any(fm['version']!=e['version'] for e in entries):errors.append('Figma/reference design version mismatch')
        snapshot=json.loads((ROOT/'figma/reference-snapshot.generated.json').read_text())
        if snapshot['tokens']!=json.loads((ROOT/'tokens/resolved-design-tokens.generated.json').read_text()):errors.append('Figma token snapshot stale')
        if {e['id'] for e in snapshot['entries']}!=set(byid):errors.append('Figma snapshot coverage mismatch')
        for e in snapshot['entries']:
            for path,expected in e['sources'].items():
                if hashlib.sha256((ROOT/path).read_bytes()).hexdigest()!=expected:errors.append('Figma source snapshot stale: '+path)
        checks['figma_reference_mappings']=len(fn)
    css='\n'.join(p.read_text() for p in files('.css'))
    defined=set(re.findall(r'(--ss-[\w-]+)\s*:',css))
    for p in files('.css'):
        for target in re.findall(r'@import\s+url\(["\']?([^"\')]+)',p.read_text()):checklink(p,target)
        for target in re.findall(r'@(?:import|reference)\s+[\"\']([^\"\']+)',p.read_text()):
            if target.startswith(('./','../')):checklink(p,target)
        if p.name.endswith('.generated.css') and '@apply' in p.read_text():errors.append('Uncompiled Tailwind output: '+str(p.relative_to(ROOT)))
        for name,has_fallback in re.findall(r'var\(\s*(--ss-[\w-]+)\s*(,?)',p.read_text()):
            if name not in defined and not has_fallback:errors.append(f'{p.relative_to(ROOT)}: undefined {name}')
    spec=importlib.util.spec_from_file_location('token_build',ROOT/'tools/build.py');build=importlib.util.module_from_spec(spec);spec.loader.exec_module(build)
    cfg=build.read('tokens/design-tokens.build.json');base={}
    for path in cfg['base']:base.update(build.flatten(build.read(path)))
    for name in base:build.encode(*build.resolve(name,base))
    checks['base_tokens']=len(base)
    resolved=build.read('tokens/resolved-design-tokens.generated.json')
    def rgb(value):return list(map(float,re.findall(r'[\d.]+',value)[:3]))
    def luminance(c):
        channels=[x/255 for x in c];linear=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in channels]
        return sum(x*y for x,y in zip(linear,[.2126,.7152,.0722]))
    def ratio(a,b):
        a,b=sorted([luminance(rgb(a)),luminance(rgb(b))]);return (b+.05)/(a+.05)
    pairs=[('text','canvas',4.5),('text','surface',4.5),('text','surface-subtle',4.5),('text-muted','canvas',4.5),('text-muted','surface',4.5),('text-muted','surface-subtle',4.5),('on-action','action',4.5),('on-action','action-hover',4.5),('action','surface',4.5),('border-strong','surface',3),('focus','surface',3),('focus','canvas',3)]+[(k,k+'-subtle',4.5) for k in ('info','danger','success','warning','sale','rating')]+[('sale','surface',4.5),('sale','canvas',4.5),('sale','surface-subtle',4.5),('rating','surface',4.5),('rating','canvas',4.5),('rating','surface-subtle',4.5),('rating-ink','rating-subtle',4.5),('on-action','sale',4.5)]+[('on-feature-'+n,'feature-'+n,4.5) for n in '1234']+[('on-sticker','sticker',4.5),('on-inverse','inverse',4.5),('text','accent-subtle',4.5),('text-muted','accent-subtle',4.5)]
    results=[]
    for theme,values in resolved.items():
        for fg,bg,target in pairs:
            actual=ratio(values['semantic.color.'+fg],values['semantic.color.'+bg]);results.append({'theme':theme,'pair':fg+'/'+bg,'ratio':round(actual,2),'target':target})
            if actual+1e-6<target:errors.append(f'{theme} {fg}/{bg}: {actual:.2f} below {target}')
    checks['color_pairs']=len(results);checks['catalog_entries']=len(entries)
    report={'result':'PASS' if not errors else 'FAIL','date':datetime.now(timezone.utc).isoformat(),'checks':dict(checks),'contrast':results,'errors':errors}
    (ROOT/'previews/qa/design-system-static-results.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({'result':report['result'],'checks':dict(checks),'errors':errors},indent=2))
    return bool(errors)
if __name__=='__main__':sys.exit(main())
