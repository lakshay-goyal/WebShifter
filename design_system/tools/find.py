"""Exact ID/name/alias discovery; no full catalog or implementation reads."""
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

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('query',nargs='?',default='');p.add_argument('--text',action='store_true');p.add_argument('--mode',choices=['source','discovery','qa','export','figma','history'],default='source');p.add_argument('--limit',type=int,default=20);a=p.parse_args()
    results=text_search(a.query,a.mode,a.limit) if a.text else find(a.query)
    print(json_text({'query':a.query,'matches':results,'decision':'found' if results else 'missing; do not invent a shipped component'},True),end='')
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError) as error:sys.exit(str(error))
