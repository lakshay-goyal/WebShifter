"""Find editable token/theme/CSS owners without reading compiled CSS bundles."""
import argparse,sys
from vault import ROOT,read,json_text
from find import normalize

def lookup(query,brand=None,mode=None,density=None,root=ROOT):
    index=read('css-ownership.index.json',root);tokens=index['tokens'];q=index['aliases'].get(normalize(query),query)
    css_to_token={v['css']:k for k,v in tokens.items()};q=css_to_token.get(q,q)
    if q not in tokens:
        hits=[s for s in index['styles'] if normalize(q) in (normalize(s['id']),*[normalize(x) for x in s['selectors']]) or (q.startswith('--ss-') and (q in s['variables'] or q in s['defines']))]
        return {'query':query,'owners':hits,'sources':[s['file'] for s in hits],'decision':'found' if hits else 'missing; inspect a supported source property','precedence':index['precedence']}
    def chain(name,seen=()):
        if name in seen:raise ValueError('Token alias cycle: '+name)
        info=tokens[name];result=[name]
        if info['alias']:result+=chain(info['alias'],seen+(name,))
        return result
    names=chain(q);source_files=[tokens[n]['file'] for n in names]
    overrides=[]
    for patch in tokens[q]['overrides']:
        scope=patch['scope']
        if scope.startswith('density/'):
            if density and scope!='density/'+density:continue
        elif brand or mode:
            b,m=scope.split('/')
            if mode and m not in ('light',mode):continue
            if brand and b not in ('agency-default',brand):continue
        overrides.append(patch)
        source_files.append(patch['file'])
        if patch['alias']:source_files += [tokens[n]['file'] for n in chain(patch['alias'])]
    def reaches(name,target,seen=None):
        seen=set() if seen is None else seen
        if name==target:return True
        if name in seen or name not in tokens:return False
        seen.add(name);t=tokens[name];nexts=[t['alias']]+[p['alias'] for p in t['overrides']]
        return any(n and reaches(n,target,seen) for n in nexts)
    owners=[{'id':s['id'],'file':s['file'],'kind':s['kind']} for s in index['styles'] if any(reaches(css_to_token.get(v,''),q) for v in s['variables'])]
    edit=tokens[q]['file']
    if brand or mode or density:
        selected=[p for p in overrides if p['scope']==(brand or 'agency-default')+'/'+(mode or 'light') or (density and p['scope']=='density/'+density)]
        if selected:edit=selected[-1]['file']
    return {'query':query,'token':q,'css':tokens[q]['css'],'editHere':edit,'aliasChain':names,'sources':list(dict.fromkeys(source_files+[s['file'] for s in owners])),'overrides':overrides,'owners':owners,'precedence':index['precedence']}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('query');p.add_argument('--brand');p.add_argument('--mode',choices=['light','dark']);p.add_argument('--density',choices=['comfortable','compact']);a=p.parse_args();print(json_text(lookup(a.query,a.brand,a.mode,a.density),True),end='')
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError) as error:sys.exit(str(error))
