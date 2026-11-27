"""Exact ID/name/alias discovery; no full catalog or implementation reads.

A miss is not a hard stop: the result suggests the nearest expressive primitives
and industry archetypes to compose from, or to extend through a proposed contract.
"""
import argparse,fnmatch,json,os,re,sys
from vault import ROOT,Store,read,json_text

def normalize(s):return re.sub(r'[^a-z0-9]+',' ',s.lower()).strip()
def find(query,store=None):
    store=store or Store();q=normalize(query)
    if not q:return []
    for fields in (('id',),('title',),('aliases',)):
        hits=[r for r in store.rows if any(q==normalize(v) for f in fields for v in (r[f] if isinstance(r[f],list) else [r[f]]))]
        if hits:return hits
    return [r for r in store.rows if any(q in normalize(v) for v in (r['id'],r['title'],r['category'],r['kind'],*r['aliases']))]

def archetype_rows(store=None):
    store=store or Store();table=store.index.get('archetypes',{'columns':[],'items':[]})
    return [dict(zip(table['columns'],row)) for row in table['items']]

def find_archetypes(query,store=None):
    q=normalize(query)
    if not q:return []
    rows=archetype_rows(store)
    exact=[a for a in rows if any(q==normalize(v) for v in (a['id'],a['title'],*a['aliases'],*a['industries']))]
    stem=lambda s:{w.rstrip('s') for w in normalize(s).split()}
    words=stem(q)
    return exact or [a for a in rows if any(q in normalize(v) or (stem(v) and stem(v)<=words) for v in (a['id'],*a['aliases'],*a['industries']))]

STOP={'a','an','and','the','of','for','with','section','component','pattern','block','ui'}
def suggest(query,store=None,limit=5,root=ROOT):
    """Nearest expressive primitives for a missing query: configured fallbacks first, then word overlap."""
    store=store or Store(root);q=normalize(query);words={w.rstrip('s') for w in q.split() if w not in STOP}
    fallbacks=read('agent-retrieval.config.json',root).get('expressiveFallbacks',{})
    picked=[]
    for phrase,ids in fallbacks.items():
        p=normalize(phrase)
        if p==q or p in q or (q and q in p):picked+=[i for i in ids if i in store.byid]
    scored=[]
    for r in store.rows:
        hay={w.rstrip('s') for v in (r['id'],r['title'],r['category'],*r['aliases'],*r.get('mood',[]),*r.get('industries',[])) for w in normalize(v).split()}
        score=len(words&hay)
        if score:scored.append((-score,r.get('expressiveness','baseline')=='baseline',r['id']))
    picked+=[i for _,_,i in sorted(scored)]
    ids=list(dict.fromkeys(picked))[:limit]
    return [{k:store.byid[i][k] for k in ('id','title','kind','category','doc','expressiveness')} for i in ids]

def eligible(path,mode='source',root=ROOT):
    cfg=read('agent-retrieval.config.json',root)
    if mode in cfg['explicitModes']:return any(fnmatch.fnmatchcase(path,p) for p in cfg['explicitModes'][mode])
    if mode=='discovery':return any(fnmatch.fnmatchcase(path,p) for p in cfg['discovery'])
    if mode!='source':raise ValueError('Unknown retrieval mode: '+mode)
    return any(path.startswith(folder+'/') for folder in cfg['sourceRoots']) and not any(fnmatch.fnmatchcase(path,p) for p in cfg['exclude'])

def source_files(mode='source',root=ROOT):
    result=[]
    for folder,dirs,files in os.walk(root):
        dirs[:]=sorted(d for d in dirs if d not in ('.git','node_modules','.obsidian','__pycache__'))
        for name in sorted(files):
            path=str((__import__('pathlib').Path(folder)/name).relative_to(root))
            if eligible(path,mode,root):result.append(path)
    return result

def text_search(query,mode='source',limit=20,root=ROOT):
    hits=[]
    for path in source_files(mode,root):
        if not path.endswith(('.md','.css','.html','.js','.py','.json','.jsonl')):continue
        try:lines=(root/path).read_text().splitlines()
        except (UnicodeError,OSError):continue
        for n,line in enumerate(lines,1):
            if query.casefold() in line.casefold():hits.append({'path':path,'line':n,'text':line.strip()[:240]});break
    hits.sort(key=lambda x:('.generated.' in x['path'],x['path']))
    return hits[:limit]

def lookup(query,store=None):
    store=store or Store();matches=find(query,store);arche=find_archetypes(query,store)
    result={'query':query,'matches':matches,'archetypes':arche}
    if matches:result['decision']='found'
    elif arche:result['decision']='archetype: start from the industry archetype blueprint, then select its section IDs'
    else:
        result['suggestions']=suggest(query,store)
        result['decision']=('nearest: compose from the suggested primitives; if they cannot express it, build a bespoke client section and propose a contract (governance/Adding and Improving Components - Contribution Guide.md)' if result['suggestions'] else 'missing: no shipped contract; build a bespoke client section and propose a contract rather than presenting it as shipped')
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('query',nargs='?',default='');p.add_argument('--text',action='store_true');p.add_argument('--mode',choices=['source','discovery','qa','export','figma','history','style'],default='source');p.add_argument('--limit',type=int,default=20);a=p.parse_args()
    if a.text:
        results=text_search(a.query,a.mode,a.limit);print(json_text({'query':a.query,'matches':results,'decision':'found' if results else 'missing'},True),end='')
    else:print(json_text(lookup(a.query),True),end='')
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError) as error:sys.exit(str(error))
