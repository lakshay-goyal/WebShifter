"""Authoring metadata and a shared deterministic dependency graph. No source blobs."""
from pathlib import Path
import json,re
ROOT=Path(__file__).resolve().parents[1]
KINDS={'component':'components','layout':'layouts','pattern':'patterns','template':'templates'}
FIELDS=('id','title','kind','category','status','version','doc','html','css','dependencies','js','metadata','styleFormat','tokenRoles','figma')
def read(path,root=ROOT):return json.loads((root/path).read_text())
def json_text(data,compact=False):return json.dumps(data,ensure_ascii=False,**({'separators':(',',':')} if compact else {'indent':2}))+'\n'
def safe_path(value,root=ROOT):
    if not isinstance(value,str) or not value or Path(value).is_absolute() or '..' in Path(value).parts:raise ValueError('Unsafe relative source path: '+str(value))
    path=(root/value).resolve()
    if not path.is_relative_to(root.resolve()):raise ValueError('Source escapes vault: '+value)
    return path

def order(ids,get):
    result=[];done=set();active=[]
    def visit(id):
        if id in done:return
        if id in active:raise ValueError('Dependency cycle: '+' -> '.join(active+[id]))
        e=get(id);active.append(id)
        for dep in e['dependencies']:visit(dep)
        active.pop();done.add(id);result.append(id)
    for id in ids:visit(id)
    return result

def validate_reference(e,path,root=ROOT):
    required={'schemaVersion','id','title','kind','category','status','version','doc','html','metadata','dependencies','aliases','summary','order'}
    if required-set(e):raise ValueError(str(path)+': missing '+', '.join(sorted(required-set(e))))
    for field in ('id','title','kind','category','status','version','doc','html','metadata'):
        if not isinstance(e[field],str) or not e[field].strip():raise ValueError('Invalid '+field+': '+str(path))
    if e['schemaVersion']!=1:raise ValueError('Unknown reference schema version')
    if not re.fullmatch('[a-z][a-z0-9-]*',e['id']) or e['kind'] not in KINDS:raise ValueError('Invalid ID/kind: '+str(path))
    if not re.fullmatch(r'\d+\.\d+\.\d+',e['version']):raise ValueError('Invalid version: '+e['id'])
    if e['status'] not in ('draft','reference','guide','validated','deprecated'):raise ValueError('Unknown status: '+e['id'])
    for field in ('dependencies','aliases','tokenRoles'):
        values=e.get(field,[])
        if not isinstance(values,list) or any(not isinstance(v,str) or not v.strip() for v in values) or len(values)!=len(set(values)):raise ValueError('Invalid '+field+': '+e['id'])
    if not isinstance(e['summary'],str) or not e['summary'].strip() or len(e['summary'])>240:raise ValueError('Invalid short summary: '+e['id'])
    if not isinstance(e.get('order',0),int):raise ValueError('Invalid ordering: '+e['id'])
    for field in ('industries','mood'):
        values=e.get(field,[])
        if not isinstance(values,list) or any(not isinstance(v,str) or not re.fullmatch('[a-z][a-z0-9-]*',v) for v in values):raise ValueError('Invalid '+field+': '+e['id'])
    if e.get('expressiveness','baseline') not in ('baseline','expressive','signature'):raise ValueError('Invalid expressiveness: '+e['id'])
    if 'preview' in e:
        preview=e['preview']
        if not isinstance(preview,dict) or preview.get('html',e['html'])!=e['html'] or not isinstance(preview.get('variants',[]),list):raise ValueError('Invalid preview: '+e['id'])
        if 'screenshots' in preview and (not preview['screenshots'].startswith('previews/qa/screenshots/') or '{brand}' not in preview['screenshots']):raise ValueError('Preview screenshots must be a previews/qa/screenshots/ template with {brand}: '+e['id'])
    expected=f"{KINDS[e['kind']]}/"+(e['category']+'/' if e['kind'] in ('component','pattern') else '')+e['id']
    if e['metadata']!=str(path.relative_to(root)) or e['metadata']!=expected+'/'+e['id']+'.'+e['kind']+'.json':raise ValueError('Metadata path/kind mismatch: '+e['id'])
    for key in ('doc','html','css','js','metadata'):
        if e.get(key) and not safe_path(e[key],root).is_file():raise ValueError(e['id']+': missing '+key)
    if e.get('interactionSource') and not e['interactionSource'].startswith('https://') and not safe_path(e['interactionSource'],root).is_file():raise ValueError(e['id']+': missing interaction source')

def source_catalog(root=ROOT):
    cfg=read('design-system.config.json',root)
    if cfg.get('schemaVersion')!=1:raise ValueError('Unknown system schema version')
    entries=[]
    for kind,folder in KINDS.items():
        for path in sorted((root/folder).rglob('*.'+kind+'.json')):
            e=json.loads(path.read_text());validate_reference(e,path,root);entries.append(e)
    entries.sort(key=lambda e:(e.get('order',10000),e['id']))
    byid={e['id']:e for e in entries}
    if len(byid)!=len(entries):raise ValueError('Duplicate reference ID')
    def get(id):
        if id not in byid:raise ValueError('Unknown dependency: '+id)
        return byid[id]
    if len({e['order'] for e in entries})!=len(entries):raise ValueError('Duplicate reference order')
    aliases={}
    for e in entries:
        for alias in [e['id'],e['title'],*e['aliases']]:
            key=re.sub(r'[^a-z0-9]+',' ',alias.casefold()).strip()
            if key in aliases and aliases[key]!=e['id']:raise ValueError('Ambiguous exact alias: '+alias)
            aliases[key]=e['id']
    order(list(byid),get)
    catalog={k:v for k,v in cfg.items() if k not in ('schemaVersion','ecommerceRoots')}
    core=order(cfg['ecommerceRoots'],get)
    catalog['profiles']={'ecommerce':{'roots':cfg['ecommerceRoots'],'resolved':core},'optional':{'resolved':[e['id'] for e in entries if e['id'] not in core]}}
    catalog['entries']=[{k:e[k] for k in FIELDS if k in e} for e in entries]
    return catalog,entries

class Store:
    """Lookup reads the small index, then only requested metadata files."""
    def __init__(self,root=ROOT):
        self.root=root;self.index=read('agent-index.json',root);art=self.index.get('art',{'columns':[],'defaults':{},'items':{}})
        self.rows=[{**dict(zip(self.index['columns'],row)),**art['defaults'],**dict(zip(art['columns'],art['items'].get(row[0],[]))),'preview':str(Path(row[self.index['columns'].index('doc')]).parent/'reference'/(row[0]+'-reference.html'))} for row in self.index['items']];self.byid={e['id']:e for e in self.rows};self.cache={};self.opened=['agent-index.json']
    def get(self,id):
        if id not in self.byid:raise ValueError('Unknown reference: '+str(id))
        if id not in self.cache:
            row=self.byid[id];path=str(Path(row['doc']).parent/(id+'.'+row['kind']+'.json'));self.cache[id]=read(path,self.root);self.opened.append(path)
        return self.cache[id]
    def closure(self,ids):return order(ids,self.get)

def selected_ids(manifest):
    result=[]
    for key in ('layouts','components','patterns','templates'):
        values=manifest.get(key,[])
        if not isinstance(values,list) or any(not isinstance(v,str) or not v for v in values):raise ValueError('Expected nonempty ID strings: '+key)
        result.extend(values)
    if not result:raise ValueError('Select at least one reference')
    return list(dict.fromkeys(result))
