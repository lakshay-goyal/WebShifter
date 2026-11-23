"""Replay fixed retrieval policies against a pinned Git baseline and current tree.
This measures tokenizer-counted file payloads, not live agent/provider usage.
Install benchmarks/requirements.txt in an isolated environment first.
"""
from pathlib import Path
import argparse,collections,hashlib,json,subprocess,time,sys,os
from vault import ROOT,read,json_text,order
from context import plan,WORKFLOWS
from find import find,source_files
from find_style import lookup
import tiktoken

def sha(blob):return hashlib.sha256(blob).hexdigest()
def duplicates(texts):
    counts=collections.Counter()
    for s in texts:
        s=__import__('re').sub(r'^---\n.*?\n---\n','',s,flags=__import__('re').S)
        for paragraph in s.split('\n\n'):
            paragraph=paragraph.strip()
            if len(paragraph.split())>=12 and not paragraph.startswith(('#','|','-','```')):counts[paragraph]+=1
    return sum(v-1 for v in counts.values() if v>1)

def run():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--out',type=Path,default=ROOT/'benchmarks/results');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
    env=read('benchmarks/environment.json');commit=env['baselineCommit'];encoding=tiktoken.get_encoding(env['encoding']);cache={}
    def old(path):
        if path not in cache:
            result=subprocess.run(['git','show',commit+':'+path],cwd=ROOT,capture_output=True,check=True);cache[path]=result.stdout
        return cache[path]
    def new(path):return (ROOT/path).read_bytes()
    baseline=json.loads(old('design-system.catalog.json'));byid={e['id']:e for e in baseline['entries']};tasks=[json.loads(s) for s in (ROOT/'benchmarks/tasks.jsonl').read_text().splitlines() if s]
    tokenfiles=['tokens/design-tokens.build.json',*json.loads(old('tokens/design-tokens.build.json'))['base']]+[str(p.relative_to(ROOT)) for p in sorted((ROOT/'themes').rglob('*.tokens.json'))]
    old_css=[e['css'] for e in baseline['entries'] if e.get('css')]+['assets/foundation-styles.css']
    def replay(task,optimized):
        started=time.perf_counter();q=task.get('query');ids=task.get('ids',[]);style=task.get('style');workflow=task['workflow'];matched=[];token=None;style_ids=[]
        paths=['agent-index.json'] if optimized else ['design-system.catalog.json']
        if optimized:
            if style:
                result=lookup(style);paths+=['css-ownership.index.json',*result['sources']];token=result.get('token');style_ids=[x['id'] for x in result['owners']]
            else:
                result=plan(ids,q,task.get('stage','planning'),workflow,platform=task.get('platform'));paths+=result['metadataRead']+result['files'];matched=result.get('ids',[]);closure=result.get('resolved',[])
        else:
            if q:
                qn=q.casefold();matched=[e['id'] for e in baseline['entries'] if qn in (e['id'].casefold(),e['title'].casefold())]
                if not matched:matched=[e['id'] for e in baseline['entries'] if qn in ' '.join([e['id'],e['title'],e['category'],e['kind']]).casefold()]
            else:matched=ids
            closure=order(matched,lambda id:byid[id]);paths+=[WORKFLOWS[workflow]]
            paths += [byid[id]['doc'] for id in closure]
            if task.get('stage')=='implementation':paths += [byid[id][k] for id in closure for k in ('html','css','js') if byid[id].get(k)]+tokenfiles
            if workflow=='add-component':paths+=['governance/Component Documentation - Authoring Template.md','governance/Design System Status and Roadmap.md']
            if workflow=='adapt-platform':paths+=['adapters/Platform Adapters - Overview.md','governance/Design System Status and Roadmap.md','adapters/shopify-theme/Shopify Storefront Theme - Adapter.md']
            if workflow=='validate-ui':paths+=['governance/Design System Status and Roadmap.md']
            if style:
                paths+=tokenfiles+old_css
                # Prior navigation has no style alias index. Ownership is checked after opening canonical sources.
                token={'action color':'semantic.color.action','control radius':'semantic.radius.control','card padding':'semantic.card.padding'}.get(style);style_ids=['grid'] if style=='responsive grid' else []
        paths=list(dict.fromkeys(paths));reader=new if optimized else old;records=[];payload=[]
        for path in paths:
            blob=reader(path);records.append({'path':path,'sha256':sha(blob)});payload.append(path+'\n'+blob.decode()+'\n')
        complete=all(f in paths for f in task['expectedFiles'])
        if 'expectedIds'in task:complete=complete and matched==task['expectedIds']
        if 'expectedClosure'in task:complete=complete and set(closure)==set(task['expectedClosure'])
        if 'expectedToken'in task:complete=complete and token==task['expectedToken']
        if 'expectedStyleId'in task:complete=complete and task['expectedStyleId'] in style_ids
        return {'id':task['id'],'workflow':workflow,'policy':'optimized' if optimized else 'baseline','success':complete,'matched':matched,'files':records,'fileCount':len(paths),'duplicateReads':len(paths)-len(set(paths)),'retrievedInputTokens':len(encoding.encode('\n'.join(payload))),'wallMs':round((time.perf_counter()-started)*1000,3),'modelInputTokens':None,'modelOutputTokens':None}
    traces=[replay(task,optimized) for optimized in (False,True) for task in tasks]
    summary={}
    for name in ('baseline','optimized'):
        rows=[r for r in traces if r['policy']==name];summary[name]={'tasks':len(rows),'successes':sum(r['success'] for r in rows),'retrievedInputTokens':sum(r['retrievedInputTokens'] for r in rows),'fileReads':sum(r['fileCount'] for r in rows),'duplicateReads':sum(r['duplicateReads'] for r in rows),'wallMs':round(sum(r['wallMs'] for r in rows),3)}
    summary['payloadReductionPercent']=round(100*(1-summary['optimized']['retrievedInputTokens']/summary['baseline']['retrievedInputTokens']),2)
    # Exact path + content digest identifies the optimized uncommitted tree without inventing a commit.
    files=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=ROOT).decode().split('\0');digest=hashlib.sha256()
    for path in sorted(set(files)-{''}):
        if path.startswith(('benchmarks/results/','previews/qa/')):continue
        if (ROOT/path).is_file():digest.update(path.encode()+b'\0'+new(path)+b'\0')
    before_notes=[old(p).decode() for p in subprocess.check_output(['git','ls-tree','-r','--name-only',commit],cwd=ROOT).decode().splitlines() if p.endswith('.md')]
    after_notes=[p.read_text() for p in ROOT.rglob('*.md') if not any(part in ('node_modules','.git','.obsidian','__pycache__') for part in p.relative_to(ROOT).parts)]
    summary.update({'baselineCommit':commit,'optimizedSourceDigest':digest.hexdigest(),'fixturesSha256':sha((ROOT/'benchmarks/tasks.jsonl').read_bytes()),'tokenizer':'tiktoken '+__import__('importlib.metadata',fromlist=['version']).version('tiktoken'),'encoding':env['encoding'],'indexBytes':(ROOT/'agent-index.json').stat().st_size,'baselineCatalogBytes':len(old('design-system.catalog.json')),'duplicateParagraphsBaselineAllNotes':duplicates(before_notes),'duplicateParagraphsOptimizedAllNotes':duplicates(after_notes),'modelInputTokens':None,'modelOutputTokens':None,'liveModelComparison':'pending; offline retrieval policies are not model sessions'})
    # Same broad text query, before and after source filtering, with artifact pollution explicit.
    from find import eligible
    pollution=[]
    baseline_paths=subprocess.check_output(['git','ls-tree','-r','--name-only',commit],cwd=ROOT).decode().splitlines()
    for query in ('--ss-color-action','purchase-panel','sourceHashes'):
        before=[path for path in baseline_paths if Path(path).suffix in ('.md','.css','.html','.js','.json','.jsonl','.py') and query in old(path).decode(errors='replace')]
        after=[path for path in source_files() if Path(path).suffix in ('.md','.css','.html','.js','.json','.jsonl','.py') and query in new(path).decode(errors='replace')]
        excluded=[path for path in before if any(__import__('fnmatch').fnmatchcase(path,pattern) for pattern in read('agent-retrieval.config.json')['exclude'])]
        pollution.append({'query':query,'baselineBroadMatches':len(before),'baselineExcludedArtifactMatches':len(excluded),'baselineExcludedArtifactPaths':excluded,'optimizedSourceMatches':len(after),'optimizedExcludedArtifactMatches':sum(any(__import__('fnmatch').fnmatchcase(path,pattern) for pattern in read('agent-retrieval.config.json')['exclude']) for path in after)})
    summary['retrievalPollution']=pollution
    (a.out/'traces.jsonl').write_text(''.join(json_text(row,True) for row in traces));(a.out/'summary.json').write_text(json_text(summary));print(json_text(summary))
    if summary['optimized']['successes']!=len(tasks):sys.exit('Optimized fixture failure')
if __name__=='__main__':run()
