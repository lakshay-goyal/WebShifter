#!/usr/bin/env python3
"""Capture append-only source evidence. Full text stays in an optional external cache.
Usage: python3 wordpress-vault/tools/capture-sources.py --cache /tmp/wp-vault-research
A changed URL creates a new hash-named record; prior records are never overwritten.
"""
import argparse, concurrent.futures, datetime, hashlib, html.parser, json, pathlib, re, sys, urllib.request, urllib.error, urllib.parse
ROOT = pathlib.Path(__file__).resolve().parents[1]
class MainText(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(); self.parts=[]; self.depth=0; self.skip=0; self.title=False; self.title_parts=[]
    def handle_starttag(self, tag, attrs):
        if tag in ('script','style'): self.skip+=1
        if tag=='title': self.title=True
        if tag in ('main','article'): self.depth+=1
        if tag in ('p','h1','h2','h3','li','pre','tr'): self.parts.append('\n') if self.depth and not self.skip else None
    def handle_endtag(self, tag):
        if tag in ('script','style'): self.skip=max(0,self.skip-1)
        if tag=='title': self.title=False
        if tag in ('main','article'): self.depth=max(0,self.depth-1)
    def handle_data(self, data):
        if self.title: self.title_parts.append(data)
        if self.depth and not self.skip: self.parts.append(data)
def capture(item, cache):
    sid,url=item
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',sid): raise ValueError('Source ID must be a kebab-case slug')
    now=datetime.datetime.now(datetime.timezone.utc).isoformat()
    record={'id':sid,'requested_url':url,'retrieved_at':now}
    try:
        allowed={'wordpress.org','developer.wordpress.org','developer.woocommerce.com','actionscheduler.org','github.com'}
        if urllib.parse.urlparse(url).scheme != 'https' or urllib.parse.urlparse(url).hostname not in allowed: raise ValueError('Source is outside the curated documentation hosts')
        req=urllib.request.Request(url,headers={'User-Agent':'AgencyWordPressKnowledgeVault/1.0 (curated documentation research)'})
        with urllib.request.urlopen(req,timeout=40) as response:
            if urllib.parse.urlparse(response.url).hostname not in allowed: raise ValueError('Redirect left curated documentation hosts')
            body=response.read(); record.update(status=response.status,url=response.url,content_type=response.headers.get('Content-Type'),last_modified=response.headers.get('Last-Modified'),etag=response.headers.get('ETag'))
        parser=MainText(); parser.feed(body.decode('utf-8',errors='replace'))
        content=re.sub(r'[ \t]+',' ',''.join(parser.parts)).strip()
        digest=hashlib.sha256(body).hexdigest()
        record.update(sha256=digest,title=''.join(parser.title_parts).strip(),extracted_words=len(content.split()),excerpt=' '.join(content.split()[:20]),archive_policy='Metadata and one short excerpt only; upstream page is canonical. This is not a complete offline mirror.')
        if not content or record['extracted_words']<60: record['review_warning']='Check extraction: little main/article text found.'
        if cache:
            cache.mkdir(parents=True,exist_ok=True); (cache/(sid+'.txt')).write_text(content)
        target=ROOT/'raw/web'/sid/(digest+'.json')
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        record.update(status='failed',error=str(exc)); target=ROOT/'raw/web'/sid/('failed-'+now.replace(':','-')+'.json')
    target.parent.mkdir(parents=True,exist_ok=True)
    if not target.exists():
        with target.open('x') as f: f.write(json.dumps(record,indent=2)+'\n')
    record['_evidence_path']=target.relative_to(ROOT).as_posix()
    return record
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--cache',type=pathlib.Path); p.add_argument('--only',nargs='*'); a=p.parse_args()
    sources={x['id']:x['url'] for x in json.loads((ROOT/'source-catalog.json').read_text())}
    if a.only: sources={k:sources[k] for k in a.only}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        records=list(pool.map(lambda item:capture(item,a.cache),sources.items()))
    for r in records: print(r['id'],r['status'],r.get('extracted_words',0),r.get('error',r.get('title','')))

    manifest_path=ROOT/'raw/source-manifest.json'
    manifest=json.loads(manifest_path.read_text()) if manifest_path.exists() else []
    for r in records:
        relative=r['_evidence_path']
        candidate=ROOT/relative
        if any(x.get('path')==relative for x in manifest): continue
        manifest.append({'id':r['id'],'url':r['requested_url'],'resolved_url':r.get('url',r['requested_url']),'captured_on':r['retrieved_at'][:10],'retrieved_at':r['retrieved_at'],'path':relative,'sha256':hashlib.sha256(candidate.read_bytes()).hexdigest(),'upstream_sha256':r.get('sha256'),'status':'captured' if r['status']==200 else 'failed','review_depth':'captured-only','review_scope':'Metadata capture; inspect relevant sections before promoting review depth.','extracted_words':r.get('extracted_words',0)})
    manifest_path.write_text(json.dumps(manifest,indent=2)+'\n')
    sys.exit(1 if any(r['status'] != 200 for r in records) else 0)
