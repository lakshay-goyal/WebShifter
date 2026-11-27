"""Source-to-screen and design acceptance. Validates evidence; never invents approval or runs a browser."""
from pathlib import Path
from collections import Counter
import copy
import datetime as dt
import hashlib
import hmac
from itertools import accumulate
import json
import math
import os
import re
import shutil
import struct
import subprocess
import tempfile
import zlib
from urllib.parse import urlparse

PLAN = 'context/design/quality-plan.json'  # deprecated; design-record.json quality_plan is preferred
COVERAGE = 'context/catalog/coverage.json'
OBSERVATIONS = 'context/evidence/quality/observations.json'
REVIEW = 'context/evidence/quality/review.json'
JUDGE = 'context/evidence/quality/judge.json'
SIMILARITY = 'context/evidence/quality/starter-similarity.json'
WEIGHTS = {'art_direction':15,'distinctiveness':10,'references':10,'brand':5,'home':5,'discovery':5,'product':15,'media':10,'content':10,'responsive':5,'behavior':5,'editability':5}
CRITICAL = {'art_direction','distinctiveness','references','product','media','content'}
# Visual categories come only from the signed, context-free visual judge (packages/verify/visual-judge.mjs).
JUDGE_OWNED = {'art_direction','distinctiveness','references','brand'}
JUDGE_CATEGORIES = ('distinctiveness','industry_fit','reference_translation','typography','imagery','rhythm')
TEMPLATE_SIGNS = ('starter_hero_composition','starter_section_order','default_palette','default_typography','placeholder_or_stock_imagery','generic_copy','uniform_card_grid','unchanged_header_footer','default_spacing_rhythm','no_signature_moment')
SIMILARITY_POLICY = {'visual_max':0.9,'structure_max':0.92}
MIN_CAPTURE = (360, 300)
MAX_CAPTURE_PIXELS = 60_000_000
DECODE_BUDGET = 6_000_000
RUNNER_KEY_ENV, RUNNER_KEY_FILE_ENV = 'AGENCY_RUNNER_KEY', 'AGENCY_RUNNER_KEY_FILE'  # honoured only when CI=true
# Human approvals are OpenSSH signatures (`ssh-keygen -Y sign -n agency-approval`) over the
# canonical record bytes, verified against the public keys pinned in this repository.
APPROVAL_NAMESPACE = 'agency-approval'
ALLOWED_SIGNERS = '.agents/harness/approvers.allowed_signers'
PRINCIPAL = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._@+-]{0,127}$')
# Test-only hooks. Unit tests set these module attributes in-process; nothing reads them from the
# environment, so an agent cannot redirect verification with a variable it exports.
TEST_HOOKS = {'allowed_signers': None, 'runner_key': None}
ROLES = {'home':{'hero','discovery','next_action'}, 'listing':{'results','filters','sort','empty'},
         'product':{'media','summary','details','next_action'}, 'article':{'introduction','sections','next_action'},
         'form':{'introduction','form','feedback'}, 'cart':{'lines','summary','empty'},
         'custom':{'introduction','next_action'}}
STATES = {'home':{'default','focus'}, 'listing':{'default','empty','focus'},
          'product':{'default','unavailable','focus'}, 'article':{'default','long_content','focus'},
          'form':{'default','error','focus'}, 'cart':{'default','empty','error','focus'}, 'custom':{'default','focus'}}


def digest(data): return hashlib.sha256(data).hexdigest()
def value_hash(value): return digest(json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode())
def read(path):
    def unique(pairs):
        d={}
        for k,v in pairs:
            if k in d: raise ValueError('duplicate JSON key: '+k)
            d[k]=v
        return d
    return json.loads(Path(path).read_text(),object_pairs_hook=unique,parse_constant=lambda v: (_ for _ in ()).throw(ValueError('non-finite JSON value')))
def need(ok, message):
    if not ok: raise ValueError(message)
def text(value): return isinstance(value,str) and bool(value.strip())
def number(v):return isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v)
def inside(root, relative, prefix=None):
    need(isinstance(relative,str) and relative and not Path(relative).is_absolute() and '..' not in Path(relative).parts,'quality path must be repository relative')
    root=Path(root).resolve();p=root/relative
    need(p.resolve().is_relative_to(root),'quality path escapes repository')
    for part in [p,*p.parents]:
        if part==root:break
        need(not part.is_symlink(),'quality path cannot traverse a symlink')
    if prefix:need(relative.startswith(prefix),'quality artifact outside '+prefix)
    return p

def artifact(root, ref, prefix='context/', suffixes=None):
    need(isinstance(ref,dict),'quality artifact needs path/sha256')
    p=inside(root,ref.get('path'),prefix)
    need(p.is_file() and p.stat().st_size>0,'quality artifact missing or empty: '+ref['path'])
    need(digest(p.read_bytes())==ref.get('sha256'),'quality artifact hash mismatch: '+ref['path'])
    if suffixes:need(p.suffix.lower() in suffixes,'quality artifact has wrong type: '+ref['path'])
    return p

def stamp(record):
    need(text(record.get('recorded_at')),'quality evidence needs recorded_at')
    try:t=dt.datetime.fromisoformat(record['recorded_at'].replace('Z','+00:00'))
    except ValueError:raise ValueError('invalid quality timestamp')
    need(t.tzinfo is not None and t<=dt.datetime.now(dt.timezone.utc)+dt.timedelta(minutes=5),'quality timestamp must have timezone and cannot be in the future')

def identity(root,record):
    need(record.get('schema_version')==1 and not isinstance(record.get('schema_version'),bool),'quality schema_version must be 1')
    need(record.get('client_id')==read(Path(root)/'context/project.json')['client_id'],'quality client identity mismatch')

def pointer(value, path):
    need(isinstance(path,str) and (path=='' or path.startswith('/')),'invalid JSON pointer')
    for k in path.split('/')[1:]:
        k=k.replace('~1','/').replace('~0','~')
        try:value=value[int(k)] if isinstance(value,list) else value[k]
        except (ValueError,KeyError,TypeError,IndexError):raise ValueError('missing projection/source pointer: '+path)
    return value

def escape(s):return str(s).replace('~','~0').replace('/','~1')
def facts(record, prefix=''):
    """Inventory every supplied nonempty leaf, including custom attributes. No industry allowlist."""
    if isinstance(record,dict):
        for k,v in sorted(record.items()):yield from facts(v,prefix+'/'+escape(k))
    elif isinstance(record,list):
        for i,v in enumerate(record):yield from facts(v,prefix+'/'+str(i))
    elif record is not None and record!='':yield prefix,record

def catalog_inventory(root):
    root=Path(root).resolve();products=[]
    for p in sorted((root/'context/data/products').glob('*/metadata.json')):
        need(not p.is_symlink() and not p.parent.is_symlink(),'catalog metadata cannot be a symlink')
        d=read(p);need(d.get('id')==p.parent.name,'catalog ID/folder mismatch')
        # Media is tracked by file AND by all supplied metadata leaves; no role is silently skipped.
        fields=[{'pointer':k,'sha256':value_hash(v),'status':'pending'} for k,v in facts(d)]
        media=[]
        for m in d.get('media',[]):
            source=inside(root,(p.parent/m['path']).relative_to(root).as_posix(),'context/data/products/')
            need(source.is_file(),'supplied media file missing: '+str(source.relative_to(root)))
            media.append({'path':source.relative_to(root).as_posix(),'sha256':digest(source.read_bytes()),'role':m.get('role','unspecified'),'status':'pending'})
        products.append({'id':d['id'],'source':{'path':p.relative_to(root).as_posix(),'sha256':digest(p.read_bytes())},'fields':fields,'media':media})
    return {'schema_version':1,'client_id':read(root/'context/project.json')['client_id'],'products':products}

def validate_coverage(root, implemented=False):
    path=Path(root)/COVERAGE;need(path.is_file(),'catalog coverage required; run inventory-content and resolve dispositions')
    record=read(path);identity(root,record);expected=catalog_inventory(root)
    got=record.get('products');need(isinstance(got,list),'coverage products must be an array')
    need(len(got)==len(expected['products']) and {x.get('id') for x in got}=={x['id'] for x in expected['products']},'catalog coverage product mismatch (missing, duplicate or stale)')
    cache={}
    def load(ref):
        key=(ref.get('path'),ref.get('sha256'))
        if key not in cache:cache[key]=read(artifact(root,ref,prefix='context/evidence/',suffixes={'.json'}))
        return cache[key]
    result={'products':len(got),'fields':0,'media':0,'pending':0,'mapped':0,'review_only':0,'withheld':0,'excluded':0}
    for exp in expected['products']:
        row=next(x for x in got if x['id']==exp['id']);need(row.get('source')==exp['source'],'catalog coverage source changed: '+exp['id'])
        source_record=read(Path(root)/exp['source']['path'])
        for kind,key in [('fields','pointer'),('media','path')]:
            entries=row.get(kind);need(isinstance(entries,list),'coverage '+kind+' missing')
            wanted={x[key]:x for x in exp[kind]};actual={x.get(key):x for x in entries}
            need(len(actual)==len(entries) and set(actual)==set(wanted),'catalog '+kind+' coverage mismatch: '+exp['id'])
            for name,item in actual.items():
                original=wanted[name];need(item.get('sha256')==original['sha256'],'catalog value/media changed: '+exp['id']+' '+name)
                if kind=='media':need(item.get('role')==original['role'],'media role changed without refreshing input: '+name)
                state=item.get('status');need(state in {'pending','mapped','review_only','withheld','excluded'},'invalid catalog disposition')
                result[kind]+=1;result[state]+=1
                if state=='pending':need(not implemented,'pending catalog disposition: '+exp['id']+' '+name);continue
                if state in {'withheld','excluded'}:
                    need(text(item.get('reason')) and text(item.get('owner')),'withheld/excluded input needs a specific reason and owner: '+name)
                    # Values remain hashed/accounted for even when no customer-facing destination is appropriate.
                    continue
                need(text(item.get('destination')),'mapped/review-only input needs a named screen or review destination: '+name)
                need(item.get('verification') in {'unverified','estimated','approved','technical'},'input needs verification status: '+name)
                need(item.get('visibility') in {'private','public','internal'},'input needs visibility: '+name)
                if state=='review_only':need(item['visibility']=='private','review-only input cannot be public')
                if item['visibility']=='public':
                    need(item['verification']=='approved','unapproved/estimated input cannot be published: '+name)
                    approval(root,item.get('approval'),[exp['source']['sha256'],original['sha256']])
                if not implemented:continue
                target=item.get('projection');need(isinstance(target,dict),'mapped input needs runtime projection evidence: '+name)
                projection=load(target)
                value=pointer(projection,target.get('pointer',''))
                expected_value=pointer(source_record,name) if kind=='fields' else original['sha256']
                if kind=='media':need(value==expected_value,'media runtime identity/hash mismatch: '+name)
                else:need(value_hash(value)==value_hash(expected_value),'source value lost or altered in runtime projection: '+name)
                if item['visibility']!='internal':
                    observed=load(item.get('rendered'))
                    need(observed.get('source_fingerprint')==item.get('source_fingerprint') and text(item.get('source_fingerprint')),'rendered catalog evidence needs current source binding')
                    if kind=='fields':
                        for _,leaf in facts(expected_value):need(normalize(str(leaf)) in normalize(observed.get('text','')),'supplied value missing from rendered screen: '+name)
                    else:need(original['sha256'] in observed.get('media_source_hashes',[]),'supplied media missing from rendered gallery/review: '+name)
    return result

def approval(root,ref,subjects):
    path=artifact(root,ref,prefix='context/evidence/',suffixes={'.json'})
    record=read(path);identity(root,record);stamp(record)
    need(record.get('status')=='approved' and record.get('actor_kind')=='human' and text(record.get('reviewer')),'actual dated human approval record required')
    # A typed actor_kind is paperwork. The owner signs the record with their own SSH key through
    # `cli.py approve`; the signature must verify against a public key pinned in ALLOWED_SIGNERS.
    verify_approval_signature(root,record,signature_file(path))
    need(set(subjects)<=set(record.get('subject_hashes',[])),'approval does not cover current design/value/asset')
    return record

# ---- Human approvals: asymmetric signatures an agent cannot produce without the owner's key. ----
def signature_file(record_path):return Path(record_path).with_name(Path(record_path).name+'.sig')
def ssh_keygen():
    exe=shutil.which('ssh-keygen');need(exe is not None,'ssh-keygen (OpenSSH 8.2 or later) is required to sign and verify human approvals')
    return exe
def allowed_signers(root):
    override=TEST_HOOKS.get('allowed_signers')
    path=Path(override) if override else Path(root)/ALLOWED_SIGNERS
    need(path.is_file() and not path.is_symlink(),'approver allow-list missing: '+ALLOWED_SIGNERS)
    keys=[line for line in path.read_text().splitlines() if line.strip() and not line.lstrip().startswith('#')]
    need(keys,'no approver public key is pinned in '+ALLOWED_SIGNERS+'; the owner adds "<principal> <ssh public key>" (see QUALITY.md)')
    return path
def approval_payload(record):return canonical({k:v for k,v in record.items() if k!='signature'})
def verify_approval_signature(root,record,sig_path):
    need('signature' not in record and 'approval_token_sha256' not in record,'legacy token/HMAC approval records are not accepted; the owner re-signs with cli.py approve --key')
    principal=record.get('reviewer')
    need(isinstance(principal,str) and PRINCIPAL.fullmatch(principal) is not None,'approval reviewer must be the signer principal listed in '+ALLOWED_SIGNERS)
    sig=Path(sig_path)
    need(sig.is_file() and not sig.is_symlink() and sig.stat().st_size>0,'human approval signature missing: '+sig.name+'; the owner runs cli.py approve with their SSH key')
    try:proc=subprocess.run([ssh_keygen(),'-Y','verify','-f',str(allowed_signers(root)),'-I',principal,'-n',APPROVAL_NAMESPACE,'-s',str(sig)],input=approval_payload(record),capture_output=True,timeout=60)
    except (OSError,subprocess.SubprocessError) as exc:raise ValueError('ssh-keygen could not verify the approval: '+str(exc))
    need(proc.returncode==0,'human approval signature does not verify for '+principal+' against '+ALLOWED_SIGNERS+'; the record was edited or signed by an unpinned key')
def sign_approval(root,record,key_path):
    """Run `ssh-keygen -Y sign` for the human (passphrase/touch prompts reach their terminal); return signature bytes."""
    key=Path(key_path).expanduser();need(key.is_file(),'approval signing key not found: '+str(key))
    with tempfile.TemporaryDirectory(prefix='agency-approval-') as tmp:
        payload=Path(tmp)/'approval.json';payload.write_bytes(approval_payload(record))
        try:proc=subprocess.run([ssh_keygen(),'-Y','sign','-f',str(key),'-n',APPROVAL_NAMESPACE,str(payload)],stdout=subprocess.DEVNULL,timeout=600)
        except (OSError,subprocess.SubprocessError) as exc:raise ValueError('ssh-keygen could not sign the approval: '+str(exc))
        sig=Path(str(payload)+'.sig');need(proc.returncode==0 and sig.is_file(),'ssh-keygen -Y sign failed; the approval was not recorded')
        data=sig.read_bytes()
    check=Path(tempfile.mkdtemp(prefix='agency-approval-check-'))/'approval.sig'
    try:check.write_bytes(data);verify_approval_signature(root,record,check)
    finally:shutil.rmtree(check.parent,ignore_errors=True)
    return data

# ---- Runner signatures: evidence an agent can type is not evidence. ----
def canonical(value):return json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
def config_dir():return Path(os.environ.get('XDG_CONFIG_HOME') or Path.home()/'.config')/'agency'
def in_ci():return os.environ.get('CI','').strip().lower()=='true'
def outside_repo(root,path,label):
    need(not Path(path).expanduser().resolve().is_relative_to(Path(root).resolve()),label+' must live outside the client repository')
def runner_key(root):
    """HMAC key shared by the capture/judge/similarity runners.

    Tamper-evidence only: whoever can run the runners can sign. The env key (a CI secret) is
    honoured only when CI=true; locally the key file lives outside the repository.
    """
    if TEST_HOOKS.get('runner_key'):return TEST_HOOKS['runner_key'].encode()
    raw=os.environ.get(RUNNER_KEY_ENV,'').strip() if in_ci() else ''
    if raw:
        need(len(raw)>=32,RUNNER_KEY_ENV+' must be at least 32 characters');return raw.encode()
    path=Path((os.environ.get(RUNNER_KEY_FILE_ENV) if in_ci() else None) or config_dir()/'runner.key').expanduser()
    need(path.is_file(),'runner signing key unavailable; run cli.py runner-key --init (or set '+RUNNER_KEY_ENV+' as a CI secret with CI=true)')
    outside_repo(root,path,'runner key file')
    key=path.read_bytes().strip();need(len(key)>=32,'runner key file must hold at least 32 bytes');return key
def key_id(key):return digest(b'agency-runner-key:'+key)[:16]
def mac(key,signer,record):
    payload={k:v for k,v in record.items() if k!='signature'}
    return hmac.new(key,canonical({'signer':signer,'record':payload}),hashlib.sha256).hexdigest()
def sign_record(record,key,signer):
    record={k:v for k,v in record.items() if k!='signature'}
    record['signature']={'alg':'hmac-sha256','signer':signer,'key_id':key_id(key),'mac':mac(key,signer,record)};return record
def verify_signature(root,record,signers,label):
    sig=record.get('signature')
    need(isinstance(sig,dict) and sig.get('alg')=='hmac-sha256' and sig.get('signer') in signers,label+' is not runner-signed; hand-written evidence is not accepted (see packages/verify/README.md)')
    key=runner_key(root);need(sig.get('key_id')==key_id(key),label+' was signed with a different runner key')
    need(isinstance(sig.get('mac'),str) and hmac.compare_digest(sig['mac'],mac(key,sig['signer'],record)),label+' runner signature mismatch; evidence was edited after it was signed')

def normalize(v):return ' '.join(str(v).split()).casefold()
def schema_check(value,schema,path='parameters'):
    """Small explicit parameter-contract subset, not a complete JSON Schema implementation."""
    need(isinstance(schema,dict) and 'type' in schema,'parameter contract needs explicit type: '+path)
    types={'object':dict,'array':list,'string':str,'boolean':bool,'integer':int,'number':(int,float),'null':type(None)}
    typ=schema['type'];need(typ in types,'unsupported parameter contract type: '+str(typ))
    need(isinstance(value,types[typ]) and not (typ in {'integer','number'} and not number(value)),'invalid parameter type: '+path)
    need('enum' not in schema or value in schema['enum'],'unsupported parameter value: '+path)
    if typ=='object':
        need(schema.get('additionalProperties') is False,'parameter object must reject unknown properties: '+path)
        props=schema.get('properties',{});need(set(value)<=set(props),'unsupported parameter: '+','.join(sorted(set(value)-set(props))))
        need(set(schema.get('required',[]))<=set(value),'missing required parameter: '+path)
        for k,v in value.items():schema_check(v,props[k],path+'.'+k)
    if typ=='array':
        need('items' in schema,'array parameter needs item contract')
        for i,v in enumerate(value):schema_check(v,schema['items'],path+'/'+str(i))
    if typ in {'number','integer'}:
        need('minimum' not in schema or value>=schema['minimum'],'parameter below minimum: '+path)
        need('maximum' not in schema or value<=schema['maximum'],'parameter above maximum: '+path)
    if typ=='string':need(len(value)>=schema.get('minLength',0),'parameter string too short: '+path)

def design_record():
    import importlib.util
    spec=importlib.util.spec_from_file_location('harness_design_record',Path(__file__).with_name('design_record.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def load_plan(root):
    """design-record.json quality_plan wins; legacy quality-plan.json is read for one version."""
    return design_record().section(root,'quality_plan',read)

def plan_hash(root):return design_record().section_hash(root,'quality_plan')

def validate_plan(root,implemented=False,approved=False):
    plan=load_plan(root);identity(root,plan)
    pre=plan.get('preflight',{})
    for k in ['industry','positioning','locale','primary_direction','font_rationale','color_rationale']:
        need(text(pre.get(k)),'design preflight missing '+k)
    need(isinstance(pre.get('audience_jobs'),list) and pre['audience_jobs'] and all(text(x) for x in pre['audience_jobs']),'preflight needs audience jobs')
    need(isinstance(pre.get('sources'),list) and pre['sources'],'preflight needs actual intake/reference sources')
    for ref in pre['sources']:artifact(root,ref)
    colors=pre.get('colors',{})
    for k in ['canvas','surface','ink','muted','action','action_hover','focus','danger','disabled']:
        need(isinstance(colors.get(k),str) and re.fullmatch(r'#[0-9a-fA-F]{6}',colors[k]),'preflight needs semantic hex color '+k)
    for role in ['display','body','label','code']:
        font=pre.get('typography',{}).get(role,{})
        for k in ['family','fallback','license_or_system_basis']:need(text(font.get(k)),'typography '+role+' missing '+k)
        need(number(font.get('weight')) and 100<=font['weight']<=1000,'invalid typography weight')
        need(number(font.get('line_height')) and font['line_height']>=1,'invalid typography line height')
        for size in ['mobile','desktop']:need(number(font.get(size)) and font[size]>0,'missing typography size: '+role+' '+size)
    spacing=pre.get('spacing',[]);need(isinstance(spacing,list) and len(spacing)>=3 and all(number(x) and x>0 for x in spacing) and spacing==sorted(set(spacing)),'preflight needs ordered positive spacing scale')
    views=plan.get('viewports',[]);need(isinstance(views,list) and len(views)>=2 and len(views)==len({v.get('width') for v in views}),'unique quality viewports required')
    need(all(isinstance(v,dict) and type(v.get('width')) is int and type(v.get('height')) is int and MIN_CAPTURE[0]<=v['width']<=4000 and MIN_CAPTURE[1]<=v['height']<=4000 for v in views),'invalid quality viewport (minimum %dx%d)'%MIN_CAPTURE)
    need(any(v['width']<=400 for v in views) and any(v['width']>=1280 for v in views),'quality plan needs narrow mobile and desktop views')
    for k in ['control_height','control_tolerance','normal_text_contrast','large_text_contrast']:
        need(number(pre.get(k)) and pre[k]>0,'preflight needs '+k)
    need(pre['control_height']>=24,'control size policy cannot be below 24 CSS px; document exceptional targets in independent accessibility review')
    need(pre['normal_text_contrast']>=4.5 and pre['large_text_contrast']>=3,'preflight cannot weaken text contrast baseline')
    map_path=Path(root)/'context/design/page-map.json';page_map=read(map_path)
    need(isinstance(page_map,dict) and isinstance(page_map.get('pages'),list) and page_map['pages'],'selected page map required')
    mapped={p['path'] for p in page_map['pages']};pages=plan.get('pages',[])
    need(len(mapped)==len(page_map['pages']) and len(pages)==len(mapped) and {p.get('path') for p in pages}==mapped,'quality pages must cover exact selected page map')
    requirements={x['id'] for x in read(Path(root)/'context/requirements.json') if x.get('status')!='excluded'}
    components=plan.get('components',[]);need(isinstance(components,list) and components,'quality component contracts required')
    comps={c.get('id'):c for c in components};need(len(comps)==len(components) and all(text(x) for x in comps),'quality component IDs must be unique')
    for c in components:
        source=inside(root,c.get('source'));need(source.suffix in {'.tsx','.jsx','.ts','.js','.php','.html','.json'},'quality component needs an executable/native component source')
        need(source.is_file() or not implemented,'quality component source missing')
        contract=read(artifact(root,c.get('parameter_contract'),suffixes={'.json'}));schema_check(c.get('parameters'),contract)
        if implemented:
            proof=read(artifact(root,c.get('contract_check'),prefix='context/evidence/',suffixes={'.json'}));stamp(proof)
            need(proof.get('exit_code')==0 and not isinstance(proof.get('exit_code'),bool) and text(proof.get('command')),'component needs successful typed/native contract check')
            need(proof.get('source_sha256')==digest(source.read_bytes()) and proof.get('parameter_contract_sha256')==c['parameter_contract']['sha256'],'typed/native contract proof is stale')
            need(proof.get('kind') in {'typecheck','native_contract'},'component contract check kind required')
            artifact(root,proof.get('log'),prefix='context/evidence/')
    case_ids=[]
    for page in pages:
        kind=page.get('kind');need(kind in ROLES,'unsupported quality page kind')
        need(text(page.get('goal')) and page.get('requirement_ids') and set(page['requirement_ids'])<=requirements,'page goal/requirement trace missing: '+page['path'])
        states=page.get('states',[]);need(isinstance(states,list) and len(states)==len(set(states)) and STATES[kind]<=set(states),'page-specific state coverage missing: '+page['path'])
        sections=page.get('sections',[]);need(isinstance(sections,list) and ROLES[kind]<={x.get('role') for x in sections},'page anatomy incomplete: '+page['path'])
        need(len({s.get('id') for s in sections})==len(sections),'duplicate section ID')
        for s in sections:
            need(text(s.get('id')) and s.get('component_id') in comps and text(s.get('purpose')),'section needs purpose and real component: '+page['path'])
            need(isinstance(s.get('content_requirements'),list) and s['content_requirements'] and all(text(x) for x in s['content_requirements']),'section needs task-specific content requirements')
        if kind=='article':need(page.get('content_mode')=='full_body','article must use full body/structured blocks, not a summary')
        if kind=='product':need(page.get('adapter_modes')==['fixture','live'] or page.get('adapter_modes')==['live','fixture'],'product presentation needs fixture/live parity')
        assertions=page.get('assertions',[]);need(isinstance(assertions,list) and assertions,'page needs observable assertions')
        for a in assertions:
            need(text(a.get('id')) and a.get('kind') in {'text','heading','media_role','region'} and text(a.get('expected')),'invalid page content assertion')
            case_ids.append(a['id'])
        need(isinstance(page.get('control_groups'),list),'page must declare control groups (may be empty)')
    need(len(case_ids)==len(set(case_ids)),'quality assertion IDs must be unique')
    references=Path(root)/'context/assets/moodboard/references/urls.json'
    principles=plan.get('reference_principles',[])
    if references.exists():
        refs=read(references)['references'];ids={r['id'] for r in refs};primary={r['id'] for r in refs if r.get('priority')=='primary'}
        need(isinstance(principles,list) and principles,'reference principles required for URL input')
        used=set()
        for principle in principles:
            need(principle.get('reference_id') in ids,'unknown reference principle source')
            for k in ['observation','adapt','avoid']:need(text(principle.get(k)),'reference principle missing '+k)
            need(principle.get('assertion_ids') and set(principle['assertion_ids'])<=set(case_ids),'reference principle lacks runtime assertions')
            used.add(principle['reference_id'])
        need(primary<=used,'primary reference is not translated into client assertions')
    categories=plan.get('categories',{})
    need(set(categories)==set(WEIGHTS),'quality categories must explicitly include every rubric category')
    for k,v in categories.items():
        need(type(v.get('applicable')) is bool,'category applicability must be boolean')
        if not v['applicable']:need(text(v.get('reason')),'non-applicable category needs rationale')
    if any(p['kind']=='product' for p in pages):need(all(categories[k]['applicable'] for k in ['product','media']),'selected product pages cannot waive product/media quality')
    if references.exists():need(categories['references']['applicable'],'reference inputs cannot waive reference quality')
    if any(p['kind']=='article' for p in pages):need(categories['content']['applicable'],'selected articles cannot waive content quality')
    need(all(categories[k]['applicable'] for k in ['brand','content','responsive','behavior','art_direction','distinctiveness']),'web quality cannot waive brand/content/responsive/behavior/art direction/starter distinctiveness')
    for kind,category in [('home','home'),('listing','discovery')]:
        if any(p['kind']==kind for p in pages):need(categories[category]['applicable'],'selected page category cannot be waived: '+category)
    editability=Path(root)/'context/design/editability.json'
    if editability.is_file() and read(editability).get('fields'):need(categories['editability']['applicable'],'editable fields cannot waive editability quality')
    previews=plan.get('previews',[])
    need(len(previews)==len(views) and {v.get('width') for v in previews}=={v['width'] for v in views},'concrete design previews required for every planned viewport')
    for preview in previews:screenshot(root,preview.get('screenshot'),preview['width'])
    if approved:
        approval_path=Path(root)/'context/evidence/quality/design-approval.json'
        need(approval_path.is_file(),'human design approval required for a passed design checkpoint')
        approval(root,{'path':'context/evidence/quality/design-approval.json','sha256':digest(approval_path.read_bytes())},[plan_hash(root),*design_record().approval_subjects(root)])
    return plan


_IMAGES={}
_MASKS={}
def _add(a,b):
    """Bytewise (a+b) mod 256 via big-int arithmetic (PNG Up filter) without a per-byte Python loop."""
    n=len(a)
    if n not in _MASKS:_MASKS[n]=(int.from_bytes(b'\x7f'*n,'big'),int.from_bytes(b'\x80'*n,'big'))
    lo,hi=_MASKS[n];x=int.from_bytes(a,'big');y=int.from_bytes(b,'big')
    return bytearray((((x&lo)+(y&lo))^((x^y)&hi)).to_bytes(n,'big'))
def decode_png(data):
    """Stdlib PNG decoder: chunk CRCs, full IDAT inflate, filter reconstruction and a colour census.
    Every row's inflated length and filter byte is checked; pixels are reconstructed for the first
    DECODE_BUDGET bytes of scanlines (the above-the-fold region of a page capture)."""
    need(data.startswith(b'\x89PNG\r\n\x1a\n'),'capture is not a PNG (page captures and previews must be PNG)')
    pos=8;ihdr=None;idat=[];palette=None;ended=False
    while pos<len(data) and not ended:
        need(pos+12<=len(data),'truncated PNG chunk')
        length=int.from_bytes(data[pos:pos+4],'big');kind=data[pos+4:pos+8];end=pos+12+length
        need(length<2**31 and end<=len(data),'truncated PNG chunk')
        body=data[pos+8:pos+8+length]
        need(zlib.crc32(kind+body)&0xffffffff==int.from_bytes(data[end-4:end],'big'),'PNG chunk CRC mismatch')
        need(ihdr is not None or (kind==b'IHDR' and length==13),'PNG must start with IHDR')
        if kind==b'IHDR':ihdr=struct.unpack('>IIBBBBB',body)
        elif kind==b'PLTE':palette=body
        elif kind==b'IDAT':idat.append(body)
        elif kind==b'IEND':ended=True
        pos=end
    need(ended and pos==len(data),'PNG is truncated or has trailing data')
    width,height,depth,ctype,comp,filt,interlace=ihdr
    need(width>0 and height>0 and width*height<=MAX_CAPTURE_PIXELS and comp==0 and filt==0,'invalid PNG header')
    need(interlace==0,'interlaced PNG captures are not accepted')
    channels={0:1,2:3,3:1,4:2,6:4}.get(ctype);need(channels is not None,'unsupported PNG colour type')
    need(depth==8 or (depth==16 and ctype!=3),'PNG captures must use 8- or 16-bit samples')
    need(ctype!=3 or (palette is not None and len(palette)%3==0),'palette PNG lacks PLTE')
    need(idat,'PNG has no image data')
    bpp=channels*depth//8;stride=width*bpp;expected=height*(stride+1)
    inflater=zlib.decompressobj()
    try:raw=inflater.decompress(b''.join(idat),expected+1)
    except zlib.error as exc:raise ValueError('PNG image data does not inflate: '+str(exc))
    need(len(raw)==expected and inflater.eof and not inflater.unconsumed_tail,'PNG image data length mismatch')
    need(max(raw[0::stride+1])<=4,'invalid PNG filter type')
    rows=min(height,max(1,DECODE_BUDGET//stride));step=1 if rows<=600 else 2
    prev=bytearray(stride);colors=Counter();counted=0
    alpha=ctype in {4,6};k=channels-(1 if alpha else 0)
    for y in range(rows):
        start=y*(stride+1)+1;f=raw[start-1];line=bytearray(raw[start:start+stride])
        if f==1:
            for c in range(bpp):line[c::bpp]=bytes(map((255).__and__,accumulate(line[c::bpp])))
        elif f==2:line=_add(line,prev)
        elif f==3:
            for i in range(stride):line[i]=(line[i]+(((line[i-bpp] if i>=bpp else 0)+prev[i])>>1))&255
        elif f==4:
            for i in range(stride):
                a=line[i-bpp] if i>=bpp else 0;b=prev[i];c=prev[i-bpp] if i>=bpp else 0
                p=a+b-c;pa=abs(p-a);pb=abs(p-b);pc=abs(p-c)
                line[i]=(line[i]+(a if pa<=pb and pa<=pc else b if pb<=pc else c))&255
        prev=line
        if y%step:continue
        samples=line[0::2] if depth==16 else line
        # Count colour samples only: gray+alpha (and RGBA) rows interleave alpha bytes.
        colors.update(zip(*(samples[c::channels] for c in range(k))) if k>1 else samples[0::channels])
        counted+=width
    dominant=max(colors.values())/counted
    return {'width':width,'height':height,'colors':len(colors),'dominant_share':round(dominant,4),'decoded_rows':rows}
def image_info(data):
    key=digest(data)
    if key not in _IMAGES:_IMAGES[key]=decode_png(data)
    return _IMAGES[key]
def screenshot(root,ref,width):
    p=artifact(root,ref,prefix='context/evidence/',suffixes={'.png'});info=image_info(p.read_bytes())
    need(info['width']==width,'screenshot viewport width mismatch: '+ref['path'])
    need(info['width']>=MIN_CAPTURE[0] and info['height']>=MIN_CAPTURE[1],'screenshot below minimum page-capture size %dx%d: %s'%(*MIN_CAPTURE,ref['path']))
    need(info['dominant_share']<0.98 and info['colors']>=8,'screenshot is blank or near-uniform (one colour covers ~98%% or too few colours): '+ref['path'])
    return info

def route_matches(template,url):
    # Route templates are explicit inputs, not regex; support /products/:handle and terminal *.
    parts=[]
    for part in template.split('/'):
        parts.append('[^/]+' if part.startswith(':') else '.*' if part=='*' else re.escape(part))
    return re.fullmatch('/'.join(parts),urlparse(url).path) is not None

def rgb(hex_value):return tuple(int(hex_value[i:i+2],16)/255 for i in (1,3,5))
def contrast(a,b):
    def lum(color):
        c=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb(color)]
        return .2126*c[0]+.7152*c[1]+.0722*c[2]
    x,y=sorted([lum(a),lum(b)]);return (y+.05)/(x+.05)

def validate_observations(root,plan,source_fingerprint,input_fingerprint):
    path=Path(root)/OBSERVATIONS;need(path.is_file(),'quality browser observations required')
    record=read(path);identity(root,record);stamp(record)
    # Only packages/verify/capture.mjs (which drives a real browser) holds the runner key.
    verify_signature(root,record,{'capture'},'browser observations')
    need(record.get('plan_sha256')==plan_hash(root),'browser quality plan hash is stale')
    need(record.get('source_fingerprint')==source_fingerprint and record.get('input_fingerprint')==input_fingerprint,'browser quality source/input fingerprint is stale')
    entries=record.get('entries',[]);keys=[(e.get('page'),e.get('width'),e.get('state')) for e in entries]
    needed={(p['path'],v['width'],state) for p in plan['pages'] for v in plan['viewports'] for state in p['states']}
    need(len(keys)==len(set(keys)) and set(keys)==needed,'quality browser page/viewport/state coverage mismatch')
    for row in entries:
        page=next(p for p in plan['pages'] if p['path']==row['page']);viewport=next(v for v in plan['viewports'] if v['width']==row['width'])
        observation=read(artifact(root,row.get('dom'),prefix='context/evidence/',suffixes={'.json'}))
        need(route_matches(page['path'],observation.get('url','')),'browser observation URL does not match planned page')
        need(observation.get('viewport')==viewport,'browser viewport dimensions mismatch')
        need(number(observation.get('document_width')) and observation['document_width']<=viewport['width']+1,'horizontal page overflow')
        screenshot(root,row.get('screenshot'),row['width'])
        need(observation.get('source_fingerprint')==source_fingerprint,'DOM observation source is stale')
        need(not observation.get('broken_images') and not observation.get('overflowing_images'),'broken or overflowing image in observed page')
        if row['state']=='default':
            for a in page['assertions']:
                if a['kind']=='text':found=normalize(a['expected']) in normalize(observation.get('text',''))
                elif a['kind']=='heading':found=any(normalize(a['expected'])==normalize(h['text']) for h in observation.get('headings',[]))
                elif a['kind']=='media_role':found=a['expected'] in observation.get('media_roles',[])
                else:found=a['expected'] in observation.get('regions',{})
                need(found,'required rendered content missing: '+a['id'])
        groups=observation.get('control_groups',{})
        for name in page['control_groups']:
            heights=groups.get(name);need(isinstance(heights,list) and heights and all(number(x) and x>0 for x in heights),'missing control geometry: '+name)
            need(max(heights)-min(heights)<=plan['preflight']['control_tolerance'],'misaligned controls: '+name)
            need(min(heights)>=plan['preflight']['control_height'],'control below agreed size: '+name)
        need(not observation.get('unresolved_colors'),'resolve transparent/blended text contrast before acceptance')
        need(observation.get('color_pairs'),'computed text contrast evidence required')
        for pair in observation['color_pairs']:
            need(pair.get('kind') in {'normal','large'},'text contrast kind required')
            for c in ['foreground','background']:need(re.fullmatch(r'#[0-9a-fA-F]{6}',str(pair.get(c,''))) is not None,'contrast must use resolved opaque computed colors')
            if pair['kind']=='large':
                size=pair.get('font_size');weight=pair.get('font_weight')
                need(number(size) and number(weight) and (size>=24 or size>=18.6667 and weight>=700),'large-text contrast exception requires measured size and weight')
            required=plan['preflight']['large_text_contrast' if pair['kind']=='large' else 'normal_text_contrast']
            need(contrast(pair['foreground'],pair['background'])>=required,'insufficient observed text contrast')
        need(isinstance(observation.get('fonts'),dict) and {'display','body','label'}<=set(observation['fonts']),'computed display/body/label typography evidence required')
        for role,font in observation['fonts'].items():
            need(role in plan['preflight']['typography'],'unknown typography role')
            expected=plan['preflight']['typography'][role]
            need(normalize(expected['family']) in {normalize(x.strip().strip(chr(34)+chr(39))) for x in font.split(',')},'computed font differs from preflight: '+role)
        state=read(artifact(root,row.get('interaction'),prefix='context/evidence/',suffixes={'.json'}));stamp(state)
        need(state.get('state')==row['state'] and state.get('outcome')=='passed' and text(state.get('action')) and text(state.get('observed')),'state requires observed interaction evidence')
    return record

def validate_review(root,plan,source_fingerprint,input_fingerprint):
    record=read(Path(root)/REVIEW);identity(root,record);stamp(record)
    need(record.get('source_fingerprint')==source_fingerprint and record.get('input_fingerprint')==input_fingerprint,'quality review source/input fingerprint is stale')
    need(record.get('plan_sha256')==plan_hash(root),'quality review plan is stale')
    need(record.get('observations_sha256')==digest((Path(root)/OBSERVATIONS).read_bytes()),'quality review observations are stale')
    need(record.get('independent') is True and text(record.get('reviewer')),'independent quality reviewer required')
    need(record.get('outcome')=='passed' and record.get('open_blockers')==[],'quality review has unresolved blockers')
    categories={k for k,v in plan['categories'].items() if v['applicable']};scores=record.get('scores',[])
    for s in scores:need(s.get('category') not in JUDGE_OWNED,'judge-owned category cannot be self-scored in review.json: '+str(s.get('category')))
    need(len(scores)==len(categories-JUDGE_OWNED) and {s.get('category') for s in scores}==categories-JUDGE_OWNED,'quality review category coverage mismatch')
    judged=validate_judge(root,source_fingerprint,input_fingerprint)
    validate_similarity(root,plan,source_fingerprint,input_fingerprint)
    scores=scores+[{'category':k,'score':judged[k]} for k in sorted(categories&JUDGE_OWNED)]
    points=0;denominator=sum(WEIGHTS[k] for k in categories)
    for s in scores:
        score=s.get('score');need(number(score) and 0<=score<=4 and float(score*2).is_integer(),'quality score must be 0..4 in half points')
        if s['category'] not in JUDGE_OWNED:
            need(text(s.get('rationale')) and s.get('evidence'),'quality score needs rationale and real evidence')
            for ref in s['evidence']:artifact(root,ref,prefix='context/evidence/')
        minimum=3 if s['category'] in CRITICAL else 2.5;need(score>=minimum,'quality category below acceptance floor: '+s['category'])
        points+=WEIGHTS[s['category']]*score/4
    score=points/denominator*100;need(score>=80,'quality score below 80/100')
    for check in ['reference_match','content_completeness','keyboard_focus_zoom','media_accuracy','adapter_parity','admin_propagation']:
        row=record.get('checks',{}).get(check,{})
        need(row.get('outcome') in {'passed','not_applicable'},'missing or failed quality hard check: '+check)
        if row['outcome']=='not_applicable':
            need(text(row.get('reason')),'quality exclusion needs rationale: '+check)
            if check=='adapter_parity':need(not any(p['kind']=='product' for p in plan['pages']),'product adapter parity cannot be waived')
            if check=='content_completeness':need(False,'content completeness cannot be waived')
            if check=='reference_match':need(not (Path(root)/'context/assets/moodboard/references/urls.json').exists(),'reference match cannot be waived')
            if check=='keyboard_focus_zoom':need(False,'web keyboard/focus/zoom acceptance cannot be waived')
            if check=='admin_propagation':
                editing=Path(root)/'context/design/editability.json'
                need(not editing.is_file() or not read(editing).get('fields'),'selected editable fields cannot waive propagation')
            if check=='media_accuracy':need(not any(p.get('media') for p in read(Path(root)/COVERAGE)['products']),'supplied product media cannot waive accuracy review')
        else:
            need(row.get('evidence'),'hard check needs evidence: '+check)
            for ref in row['evidence']:artifact(root,ref,prefix='context/evidence/')
    return {'outcome':'passed','score':round(score,3),'applicable_categories':sorted(categories),'judge':{k:judged[k] for k in sorted(JUDGE_OWNED)},'limitation':'Runner HMAC signatures are tamper-evidence only: anyone who can run the runners (including the building agent) can sign captures, judge and similarity records. True proof needs ecom-visual-qa run in CI with a CI-secret runner key. Human approvals are SSH signatures from keys pinned in '+ALLOWED_SIGNERS+'.'}

def half_floor(v):return math.floor(v*2)/2
def median(values):
    ordered=sorted(values);n=len(ordered)
    return ordered[n//2] if n%2 else (ordered[n//2-1]+ordered[n//2])/2

def bound_capture(root,record,label,source_fingerprint,input_fingerprint):
    need(record.get('observations_sha256')==digest((Path(root)/OBSERVATIONS).read_bytes()),label+' does not describe the current signed captures')
    need(record.get('source_fingerprint')==source_fingerprint and record.get('input_fingerprint')==input_fingerprint,label+' source/input fingerprint is stale')

def validate_judge(root,source_fingerprint,input_fingerprint):
    """Visual scores come from a separate vision-model session (packages/verify/visual-judge.mjs), never review.json."""
    path=Path(root)/JUDGE;need(path.is_file(),'signed visual judge record required; run packages/verify/visual-judge.mjs')
    record=read(path);identity(root,record);stamp(record)
    verify_signature(root,record,{'visual-judge'},'visual judge record')
    bound_capture(root,record,'visual judge record',source_fingerprint,input_fingerprint)
    need(text(record.get('model')) and record.get('builder_context') is False,'visual judge must name its model and run without builder context')
    sheets=record.get('contact_sheets');need(isinstance(sheets,list) and sheets,'visual judge needs build/reference contact sheets')
    for ref in sheets:artifact(root,ref,prefix='context/evidence/')
    runs=record.get('runs');need(isinstance(runs,list) and len(runs)>=3 and len(runs)%2==1,'visual judge needs an odd number (>=3) of independent runs')
    for run in runs:
        need(isinstance(run,dict) and set(run.get('scores',{}))==set(JUDGE_CATEGORIES),'judge run must score every visual category')
        for v in run['scores'].values():need(number(v) and 0<=v<=4 and float(v*2).is_integer(),'judge score must be 0..4 in half points')
        need(isinstance(run.get('template_signs'),dict) and set(run['template_signs'])==set(TEMPLATE_SIGNS) and all(type(x) is bool for x in run['template_signs'].values()),'judge run must answer every starter-template sign')
    med={k:median([r['scores'][k] for r in runs]) for k in JUDGE_CATEGORIES}
    need(record.get('median')==med,'visual judge median does not match its runs')
    signs=sorted(s for s in TEMPLATE_SIGNS if sum(r['template_signs'][s] for r in runs)*2>len(runs))
    need(record.get('template_signs_present')==signs,'visual judge template-sign majority does not match its runs')
    distinct=min(med['distinctiveness'],2.0) if signs else med['distinctiveness']
    return {'distinctiveness':distinct,'art_direction':half_floor((med['typography']+med['imagery']+med['rhythm'])/3),
            'references':med['reference_translation'],'brand':med['industry_fit'],'template_signs':signs}

def validate_similarity(root,plan,source_fingerprint,input_fingerprint):
    """Fail output that is still the starter: perceptual hash + DOM section sequence vs the unmodified boilerplate."""
    path=Path(root)/SIMILARITY;need(path.is_file(),'signed starter-similarity record required; run packages/verify/starter-similarity.mjs')
    record=read(path);identity(root,record);stamp(record)
    verify_signature(root,record,{'starter-similarity'},'starter-similarity record')
    bound_capture(root,record,'starter-similarity record',source_fingerprint,input_fingerprint)
    artifact(root,record.get('baseline'),prefix='packages/verify/baselines/',suffixes={'.json'})
    pinned=starter_baseline_pin(root)
    need(pinned is not None,'starter baseline is not pinned (version.json starter_baseline_sha256 is null); a maintainer must capture the starter baseline from a clean boilerplate with starter-similarity.mjs --capture-baseline')
    need(record['baseline'].get('sha256')==pinned,'starter-similarity baseline does not match the starter_baseline_sha256 pinned in version.json; compare against the maintainer-captured baseline')
    limits=record.get('thresholds',{})
    for k,ceiling in SIMILARITY_POLICY.items():need(number(limits.get(k)) and 0<limits[k]<=ceiling,'starter-similarity threshold '+k+' missing or looser than policy '+str(ceiling))
    rows=record.get('comparisons');need(isinstance(rows,list) and rows,'starter-similarity needs page comparisons')
    planned={(p['path'],v['width']) for p in plan['pages'] for v in plan['viewports']}
    need({(r.get('page'),r.get('width')) for r in rows}==planned and len(rows)==len(planned),'starter-similarity must compare every planned page and viewport')
    for r in rows:
        for k in ['visual_similarity','structure_similarity']:need(number(r.get(k)) and 0<=r[k]<=1,'starter-similarity '+k+' must be 0..1')
        need(r['visual_similarity']<limits['visual_max'] and r['structure_similarity']<limits['structure_max'],'output is too similar to the unmodified starter: %s @%s (visual %.3f, structure %.3f)'%(r['page'],r['width'],r['visual_similarity'],r['structure_similarity']))
    need(record.get('outcome')=='passed','starter-similarity outcome is not passed')
    return record

def version_manifest(root):
    """The client repository's harness version.json, or the one beside this module."""
    local=Path(root)/'.agents/harness/version.json'
    return read(local if local.is_file() else Path(__file__).with_name('version.json'))

def starter_baseline_pin(root):
    pin=version_manifest(root).get('starter_baseline_sha256')
    need(pin is None or (isinstance(pin,str) and re.fullmatch(r'[0-9a-f]{64}',pin) is not None),'version.json starter_baseline_sha256 must be null or a sha256')
    return pin

def validate(root,phase,source_fingerprint=None,input_fingerprint=None,approved=False):
    need(phase in {'catalog','design','implementation','review'},'invalid quality phase')
    coverage=validate_coverage(root,implemented=phase in {'implementation','review'})
    if phase=='catalog':return {'outcome':'passed','phase':phase,'coverage':coverage,'note':'Pending dispositions are permitted only while planning.'}
    need(coverage['pending']==0,'resolve every supplied field/media disposition before completing design')
    plan=validate_plan(root,implemented=phase in {'implementation','review'},approved=approved)
    if phase=='design':return {'outcome':'passed','phase':phase,'coverage':coverage,'note':'Design plan validation is not rendered UI acceptance.'}
    need(text(source_fingerprint) and text(input_fingerprint),'implementation quality requires current fingerprints')
    # Per-input render proof must match this revision, not merely any copied fingerprint.
    for product in read(Path(root)/COVERAGE)['products']:
        for item in product['fields']+product['media']:
            if item['status'] in {'mapped','review_only'} and item.get('visibility')!='internal':need(item.get('source_fingerprint')==source_fingerprint,'catalog render proof is stale')
    observations=validate_observations(root,plan,source_fingerprint,input_fingerprint)
    if phase=='review':return {**validate_review(root,plan,source_fingerprint,input_fingerprint),'phase':phase,'coverage':coverage}
    return {'outcome':'passed','phase':phase,'coverage':coverage,'observations':len(observations['entries'])}


def refresh_inventory(root):
    fresh=catalog_inventory(root);path=Path(root)/COVERAGE
    if not path.exists():return fresh
    old=read(path);identity(root,old)
    products={p['id']:p for p in old.get('products',[])}
    for p in fresh['products']:
        prior=products.get(p['id'],{})
        for kind,key in [('fields','pointer'),('media','path')]:
            previous={x[key]:x for x in prior.get(kind,[])}
            for i,row in enumerate(p[kind]):
                before=previous.get(row[key],{})
                if before.get('sha256')==row['sha256'] and (kind!='media' or before.get('role')==row['role']):p[kind][i]=copy.deepcopy(before)
    return fresh
