#!/usr/bin/env python3
"""Local ecommerce harness. Standard library only; never runs remote mutations."""
import argparse
import contextlib
import datetime as dt
import decimal
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import uuid

STAGES = ['explore','intake','catalog','scope','marketplace','scaffold','design','admin-model','plan','test','implement','review','verify','seo','release']
# Harness 3.1.0 added 'seo'; journals and run.json snapshots written with the 14-stage list are healed on read.
LEGACY_STAGE_SETS = [set(STAGES)-{'seo'}]
SEO_WAIVER = 'context/evidence/seo/seo-waiver.json'
STATUSES = {'pending','in_progress','passed','failed','blocked','stale'}
EXCLUDED = {'.git','node_modules','vendor','.turbo','.shopify','.expo','build','dist','coverage','__pycache__','context','shopify-vault','wordpress-vault','uploads','artifacts'}
SOURCE_EXTENSIONS = {'.ts','.tsx','.js','.jsx','.mjs','.cjs','.php','.css','.json','.toml','.yaml','.yml','.html','.md','.py','.sh','.graphql','.gql'}
MOODBOARD_IMAGE_EXTENSIONS = {'.avif','.gif','.jpeg','.jpg','.png','.svg','.webp'}
# Agency-owned art direction (fonts, SVG motifs, shape language, signature sections,
# decorative layers) lives only in the per-client signature layer of each platform.
SIGNATURE_ROOTS = {'wordpress':(re.compile(r'^wordpress/themes/[^/]+/signature/'),),
                   'shopify':(re.compile(r'^apps/storefront/app/signature/'),re.compile(r'^apps/storefront/public/signature/'))}
SIGNATURE_SCAN_EXTENSIONS = {'.svg','.css','.ts','.tsx','.js','.jsx','.mjs','.php','.html','.json','.liquid','.txt'}
# Truth guardrail for the agency layer: claims are merchant content, never decoration.
CONTENT_CLAIM = re.compile(r'(?i)(\u2605|\b\d(?:\.\d)?\s*(?:out of 5|stars?)\b|\brated\s+\d|\b\d[\d,.]*k?\+?\s*(?:reviews?|ratings?|happy customers|customers|sold)\b'
                           r'|[$\u20ac\u00a3\u20b9\u00a5]\s?\d|\b\d+\s?%\s*off\b|\bonly\s+\d+\s+left\b|\bends\s+in\b|\bcountdown\b|\bbest[- ]?sellers?\b'
                           r'|\blimited time\b|\bthank(?:s| you) for (?:subscribing|signing up)\b|\byou(?:\'re| are) subscribed\b)')

class HarnessError(ValueError): pass

def now(): return dt.datetime.now(dt.timezone.utc).isoformat()
def digest(data): return hashlib.sha256(data).hexdigest()
def no_duplicates(pairs):
    result={}
    for key,value in pairs:
        if key in result: raise HarnessError('duplicate JSON key: '+key)
        result[key]=value
    return result

def read_json(path):
    try: return json.loads(Path(path).read_text(),object_pairs_hook=no_duplicates)
    except (OSError,json.JSONDecodeError) as exc: raise HarnessError(f'{path}: {exc}') from exc

def atomic_json(path,value):
    path=Path(path); path.parent.mkdir(parents=True,exist_ok=True)
    fd,temp=tempfile.mkstemp(prefix='.'+path.name+'.',dir=path.parent)
    try:
        with os.fdopen(fd,'w') as stream:
            json.dump(value,stream,indent=2,sort_keys=True); stream.write('\n'); stream.flush(); os.fsync(stream.fileno())
        os.replace(temp,path)
    finally:
        if os.path.exists(temp): os.unlink(temp)

def atomic_text(path,value):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    fd,temp=tempfile.mkstemp(prefix='.'+path.name+'.',dir=path.parent)
    try:
        with os.fdopen(fd,'w') as stream: stream.write(value);stream.flush();os.fsync(stream.fileno())
        os.replace(temp,path)
    finally:
        if os.path.exists(temp): os.unlink(temp)

def inside(root,value):
    root=Path(root).resolve(); path=(root/value).resolve()
    if not path.is_relative_to(root): raise HarnessError('path escapes repository: '+str(value))
    return path

def inventory_module():
    spec=importlib.util.spec_from_file_location('harness_inventory',Path(__file__).with_name('inventory.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def source_files(root):
    root=Path(root).resolve()
    inventory_path=Path(__file__).with_name('inventory.py')
    if inventory_path.exists():
        spec=importlib.util.spec_from_file_location('harness_inventory_sources',inventory_path)
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        yield from module.source_files(root)
        return
    for directory,dirs,files in os.walk(root,followlinks=False):
        dirs[:]=sorted(d for d in dirs if d not in EXCLUDED and not (Path(directory)/d).is_symlink())
        relative=Path(directory).relative_to(root).as_posix()
        if relative.startswith('wordpress/site/web/wp') or relative.startswith('wordpress/site/web/app/mu-plugins/agency'):
            dirs[:]=[]; continue
        for name in sorted(files):
            path=Path(directory)/name
            if path.is_symlink() or name.startswith('.env') or name.endswith(('.log','.sql','.lock','.tsbuildinfo','.pem','.key')): continue
            if path.suffix in SOURCE_EXTENSIONS: yield path

def fingerprint(root):
    root=Path(root).resolve()
    inventory_path=Path(__file__).with_name('inventory.py')
    if inventory_path.exists():
        spec=importlib.util.spec_from_file_location('harness_inventory_fingerprint',inventory_path)
        module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
        files=module.source_files(root)
    else: files=source_files(root)
    return digest(json.dumps({p.relative_to(root).as_posix():digest(p.read_bytes()) for p in files},sort_keys=True).encode())

def semantic(value, name=''):
    """Strip only schema-owned workflow fields, never nested business properties."""
    if name in {'requirements.json','tasks.json'} and isinstance(value,list):
        return [{**{k:v for k,v in item.items() if k not in {'status','evidence','history','acceptance_evidence','updated_at','completed_at','started_at','last_run'}}, **({'_excluded':True} if item.get('status')=='excluded' else {})} if isinstance(item,dict) else item for item in value]
    if name=='marketplace-decisions.json' and isinstance(value,dict):
        return {**value,'decisions':[{k:v for k,v in item.items() if k not in {'installation_status','activation_status','verification_evidence','last_run'}} for item in value.get('decisions',[])]}
    if name=='editability.json' and isinstance(value,dict):
        return {**value,'fields':[{k:v for k,v in field.items() if k!='verification'} for field in value.get('fields',[])]}
    return value

def input_domains(root):
    root=Path(root).resolve(); paths=[]
    for name in ['intake','assets','data']:
        folder=root/'context'/name
        if folder.exists(): paths.extend(p for p in folder.rglob('*') if p.is_file() and not p.is_symlink() and not p.name.startswith('.env'))
    question=root/'context/questions.md'
    if question.exists(): paths.append(question)
    domains={'raw':digest(json.dumps({p.relative_to(root).as_posix():digest(p.read_bytes()) for p in sorted(paths)},sort_keys=True).encode())}
    for domain,names in {'requirements':['requirements.json'],'tasks':['tasks.json'],'composition':['composition.json'],'design':['design'],'research':['research'],'catalog':['catalog/coverage.json'],'solution':['client-profile.json','feature-matrix.json','solution.md','services','catalog/import-plan.json','catalog/normalized.json','catalog/media-manifest.json','decisions'],'plan':['test-plan.md']}.items():
        records={}
        for name in names:
            target=root/'context'/name
            candidates=target.rglob('*') if target.is_dir() else [target]
            for path in candidates:
                if not path.is_file() or path.is_symlink() or path.name in {'lifecycle.json','activation-evidence.json'}: continue
                if path.suffix=='.json': records[path.relative_to(root).as_posix()]=semantic(read_json(path),path.name)
                else: records[path.relative_to(root).as_posix()]=digest(path.read_bytes())
        domains[domain]=digest(json.dumps(records,sort_keys=True).encode())
    return domains

def input_fingerprint(root):
    return digest(json.dumps(input_domains(root),sort_keys=True).encode())

def reconcile_checkpoint_inputs(root,state):
    """Invalidate consumers of changed contracts on every checkpoint, not only pass."""
    current=input_domains(root);previous=state.get('input_domains',{})
    starts={'catalog':'catalog','raw':'intake','requirements':'scope','tasks':'plan','composition':'scaffold','design':'design','research':'design','solution':'scope','plan':'plan'}
    changed=[key for key in current if current[key]!=previous.get(key)]
    if changed:
        earliest=min(STAGES.index(starts[key]) for key in changed)
        for stage in STAGES[earliest:]:
            if state['stages'][stage]['status']=='passed': state['stages'][stage]['status']='stale'
        state['input_domains']=current;state['input_fingerprint']=input_fingerprint(root)
        save_state(root,state,'input_drift',{'changed_domains':changed,'invalidated_from':STAGES[earliest]})
    source=fingerprint(root)
    if source!=state.get('source_fingerprint'):
        for stage in ['review','verify','seo','release']:
            if state['stages'][stage]['status']=='passed': state['stages'][stage]['status']='stale'
        state['source_fingerprint']=source
        save_state(root,state,'implementation_drift',{'invalidated':['review','verify','seo','release']})

@contextlib.contextmanager
def state_lock(root):
    for relative in ['context','context/state','context/state/coordinator.lock']:
        if (Path(root)/relative).is_symlink(): raise HarnessError('context/state cannot traverse symlinks')
    path=Path(root)/'context/state/coordinator.lock'; path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('a+') as stream:
        try: fcntl.flock(stream,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError: raise HarnessError('another coordinator holds the state lock')
        try: yield
        finally: fcntl.flock(stream,fcntl.LOCK_UN)

def valid_json(text):
    try: json.loads(text);return True
    except json.JSONDecodeError:return False

def migrate_stages(state):
    """Heal a state written before a stage was added (only the exact known gap; anything else stays invalid)."""
    if isinstance(state,dict) and isinstance(state.get('stages'),dict) and set(state['stages']) in LEGACY_STAGE_SETS:
        state['stages']={s:state['stages'].get(s,{'status':'pending','evidence':None}) for s in STAGES}
    return state

def read_state(root):
    journal=Path(root)/'context/state/events.jsonl'
    latest=None
    if journal.exists():
        lines=journal.read_text().splitlines()
        expected_revision=0
        for index,line in enumerate(lines):
            try: event=json.loads(line)
            except json.JSONDecodeError:
                if index==len(lines)-1: break # interrupted final append; recovered on next write
                raise HarnessError('journal corruption before final record')
            if not isinstance(event,dict) or not all(k in event for k in ('id','at','type','state','details')): raise HarnessError('invalid journal event; preserve journal and restore from backup')
            candidate=migrate_stages(event['state'])
            if not isinstance(candidate,dict) or candidate.get('revision')!=expected_revision or not candidate.get('client_id') or set(candidate.get('stages',{}))!=set(STAGES): raise HarnessError('invalid journal state/revision')
            project=read_json(Path(root)/'context/project.json')
            if candidate.get('project_id',project.get('project_id') if candidate.get('schema_version')==1 else None)!=project.get('project_id'): raise HarnessError('journal/project identity mismatch')
            if candidate['client_id']!=project.get('client_id'): raise HarnessError('journal/client identity mismatch')
            latest=candidate;expected_revision+=1
    if latest is not None: return latest
    return migrate_stages(read_json(Path(root)/'context/state/run.json'))

def save_state(root,state,event_type,details):
    project_path=Path(root)/'context/project.json';project=read_json(project_path)
    if not project.get('project_id'):
        project['project_id']=str(uuid.uuid4());atomic_json(project_path,project)
    state['project_id']=project['project_id'];state['schema_version']=2
    state['revision']=state.get('revision',0)+1; state['updated_at']=now()
    path=Path(root)/'context/state/events.jsonl'; path.parent.mkdir(parents=True,exist_ok=True)
    # Journal is the source of truth; snapshots are recoverable projections.
    if path.exists():
        raw=path.read_bytes(); chunks=raw.splitlines(keepends=True)
        if chunks:
            try: json.loads(chunks[-1])
            except json.JSONDecodeError:
                with path.open('r+b') as stream: stream.truncate(len(raw)-len(chunks[-1]))
            else:
                if not raw.endswith(b'\n'):
                    with path.open('ab') as stream: stream.write(b'\n')
    event={'id':str(uuid.uuid4()),'at':now(),'type':event_type,'details':details,'state':state}
    with path.open('a') as stream:
        stream.write(json.dumps(event,sort_keys=True)+'\n');stream.flush();os.fsync(stream.fileno())
    atomic_json(Path(root)/'context/state/run.json',state)
    handoff=Path(root)/'context/handoff.md'
    next_stage=next((s for s in STAGES if state['stages'][s]['status']!='passed'),'complete')
    atomic_text(handoff,'# Session handoff\n\n'+f"Client: {state['client_id']}\nRevision: {state['revision']}\nSource fingerprint: {state['source_fingerprint']}\nNext stage: {next_stage}\nLast action: {event_type}\n\nRead context/state/run.json, requirements.json, tasks.json and relevant knowledge before continuing. Read context/session-notes.md for agent-authored decisions, blockers, changed files and exact next task.\n")

def initialize(root,client,platform=None):
    root=Path(root).resolve()
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,63}',client): raise HarnessError('client must be a lowercase slug')
    platform=platform or ('wordpress' if (root/'agency.config.json').exists() else 'shopify')
    if platform not in {'shopify','wordpress'}: raise HarnessError('unknown platform')
    with state_lock(root):
        project=root/'context/project.json'
        if project.exists():
            old=read_json(project)
            if old.get('client_id')!=client or old.get('platform')!=platform: raise HarnessError('context belongs to a different client/platform')
        else: old=None
        for name in ['intake','assets/moodboard','assets/brand','data/products','knowledge','state','design','research','evidence','decisions','services','catalog']:
            (root/'context'/name).mkdir(parents=True,exist_ok=True)
        data=old or {'schema_version':1,'client_id':client,'platform':platform,'parallelism':{'default_max_workers':5,'absolute_max_workers':10},'created_at':now()}
        if not data.get('project_id'): data['project_id']=str(uuid.uuid4())
        atomic_json(project,data)
        for name,value in [('requirements.json',[]),('tasks.json',[]),('design/editability.json',{'fields':[],'exceptions':[]})]:
            p=root/'context'/name
            if not p.exists(): atomic_json(p,value)
        for name,content in [('questions.md','# Client questions\n\nRead all PRD/toolbook inputs before generating focused questions. Preserve answers.\n'),('session-notes.md','# Session notes\n\nRecord decisions, completed tasks, changed paths, blockers and next task here.\n')]:
            p=root/'context'/name
            if not p.exists(): p.write_text(content)
        journal=root/'context/state/events.jsonl'
        if journal.exists() and not (root/'context/state/run.json').exists():
            lines=journal.read_text().splitlines()
            if not lines or len(lines)==1 and not valid_json(lines[0]):
                journal.rename(journal.with_name('initialization-torn-'+str(uuid.uuid4())+'.jsonl'))
        if (root/'context/state/events.jsonl').exists() or (root/'context/state/run.json').exists():
            state=read_state(root)
            if state.get('project_id')!=data['project_id']:
                state['project_id']=data['project_id'];save_state(root,state,'identity_upgraded',{'project_id':data['project_id']})
            else: atomic_json(root/'context/state/run.json',state)
            return data
        state={'schema_version':1,'client_id':client,'revision':-1,'source_fingerprint':fingerprint(root),'input_fingerprint':input_fingerprint(root),'input_domains':input_domains(root),'stages':{s:{'status':'pending','evidence':None} for s in STAGES},'workers':{}}
        save_state(root,state,'initialized',{'platform':platform})
        return data

def normalize_stage(stage):
    stage=stage.removeprefix('ecom-'); stage={'explode':'explore'}.get(stage,stage)
    if stage not in STAGES: raise HarnessError('unknown stage: '+stage)
    return stage

def validate_evidence(root,path,stage=None, *, fresh=True, task=None, required_checks=None):
    p=inside(root,path)
    if not p.is_relative_to((Path(root)/'context/evidence').resolve()): raise HarnessError('evidence must be inside context/evidence')
    evidence=read_json(p)
    schema_issues=schema_errors(evidence,'evidence')
    if schema_issues: raise HarnessError('; '.join(schema_issues))
    project=read_json(Path(root)/'context/project.json')
    if evidence.get('project_id')!=project.get('project_id'): raise HarnessError('evidence project identity mismatch')
    if evidence.get('client_id')!=project['client_id']: raise HarnessError('evidence client identity mismatch')
    if fresh and evidence.get('environment_id')!=project.get('environment_id',project['client_id']+'-local'): raise HarnessError('evidence environment identity mismatch')
    if task and (task['id'] not in evidence.get('task_ids',[]) or not set(task['requirement_ids'])<=set(evidence.get('requirement_ids',[]))): raise HarnessError('evidence task/requirement mismatch')
    if task and evidence.get('stage') not in {'implement','review','verify'}: raise HarnessError('task evidence stage mismatch')
    if not re.fullmatch(r'[0-9a-f]{64}',str(evidence.get('source_fingerprint',''))) or not re.fullmatch(r'[0-9a-f]{64}',str(evidence.get('input_fingerprint',''))): raise HarnessError('evidence fingerprints invalid')
    if evidence.get('outcome')!='passed': raise HarnessError('evidence outcome is not passed')
    if stage and evidence.get('stage')!=stage: raise HarnessError('evidence stage mismatch')
    if fresh and evidence.get('source_fingerprint')!=fingerprint(root): raise HarnessError('evidence source fingerprint is stale')
    if fresh and evidence.get('input_fingerprint')!=input_fingerprint(root): raise HarnessError('evidence input fingerprint is stale')
    if not evidence.get('recorded_at') or not evidence.get('environment'): raise HarnessError('evidence needs recorded_at and environment')
    try: recorded=dt.datetime.fromisoformat(evidence['recorded_at'].replace('Z','+00:00'))
    except (ValueError,TypeError): raise HarnessError('evidence recorded_at must be an ISO timestamp')
    if recorded.tzinfo is None: raise HarnessError('evidence timestamp needs timezone')
    age=(dt.datetime.now(dt.timezone.utc)-recorded).total_seconds()
    if age < -300 or fresh and age > int(project.get('acceptance_max_age_seconds',86400)): raise HarnessError('evidence timestamp is outside acceptance freshness window')
    if evidence.get('stage')=='test':
        result=evidence.get('test_result',{})
        if result.get('mode') not in {'expected_red','regression'} or not result.get('command') or type(result.get('exit_code')) is not int: raise HarnessError('test evidence needs command, exit code and expected_red/regression mode')
        if result['mode']=='expected_red' and (result['exit_code']==0 or not result.get('expected_failure')) or result['mode']=='regression' and result['exit_code']!=0: raise HarnessError('test process result contradicts declared test mode')
    checks=evidence.get('checks')
    if not isinstance(checks,list) or not checks: raise HarnessError('evidence must contain checks')
    for check in checks:
        if not isinstance(check,dict) or not check.get('name') or check.get('outcome')!='passed': raise HarnessError('each evidence check needs a name and passed outcome')
        artifact=inside(root,check.get('artifact',''))
        if not artifact.is_file() or not artifact.is_relative_to((Path(root)/'context/evidence').resolve()): raise HarnessError('check artifact must exist under context/evidence')
        if check.get('sha256')!=digest(artifact.read_bytes()): raise HarnessError('artifact hash missing or mismatched')
    if required_checks and not set(required_checks)<=set(c.get('id',c.get('name')) for c in checks): raise HarnessError('evidence missing required acceptance checks')
    return evidence

def validate_products(root):
    errors=[];ids=set();skus=set()
    for folder in (Path(root)/'context/data/products').iterdir():
        if folder.is_dir() and not (folder/'metadata.json').is_file(): errors.append(str(folder)+': metadata.json missing')
    for path in sorted((Path(root)/'context/data/products').glob('*/metadata.json')):
        try:
            if path.is_symlink() or path.parent.is_symlink(): raise HarnessError('product metadata paths cannot be symlinks')
            product=read_json(path)
            errors.extend(schema_errors(product,'product'))
            if not isinstance(product,dict): raise HarnessError('metadata must be an object')
            label=str(path.relative_to(root))
            if product.get('schema_version')!=1: errors.append(f'{label}: schema_version must be 1')
            if product.get('type') not in {'physical','digital','subscription','bundle','booking','service'}: errors.append(f'{label}: unknown product type')
            declared=product.get('options',[])
            option_values={}
            if not isinstance(declared,list): errors.append(f'{label}: options must be an array');declared=[]
            for option in declared:
                if not isinstance(option,dict) or not isinstance(option.get('name'),str) or not isinstance(option.get('values'),list) or not option.get('values') or not all(isinstance(x,str) and x for x in option.get('values',[])):
                    errors.append(f'{label}: invalid declared option');continue
                if option['name'] in option_values: errors.append(f'{label}: duplicate option name')
                option_values[option['name']]=set(option['values'])
            for field in ['id','title','type','currency']:
                if not isinstance(product.get(field),str) or not product[field].strip(): errors.append(f'{label}: missing {field}')
            pid=product.get('id')
            if pid!=path.parent.name: errors.append(f'{label}: product ID must match folder name')
            if pid in ids: errors.append(f'{label}: duplicate product ID')
            ids.add(pid)
            if not re.fullmatch('[A-Z]{3}',str(product.get('currency',''))): errors.append(f'{label}: currency must be a three-letter uppercase code')
            variants=product.get('variants',[])
            if not isinstance(variants,list) or not variants: errors.append(f'{label}: variants must be nonempty');continue
            variant_ids=set(); combinations=set()
            for variant in variants:
                if not isinstance(variant,dict): errors.append(f'{label}: invalid variant');continue
                vid=variant.get('id');sku=variant.get('sku')
                if not vid or vid in variant_ids: errors.append(f'{label}: missing/duplicate variant ID')
                variant_ids.add(vid)
                if not isinstance(sku,str) or not sku: errors.append(f'{label}: missing SKU')
                elif sku in skus: errors.append(f'{label}: duplicate SKU {sku}')
                skus.add(sku)
                price=variant.get('price')
                if not isinstance(price,str) or not re.fullmatch(r'\d+(?:\.\d+)?',price): errors.append(f'{label}: price must be a nonnegative decimal string')
                elif not decimal.Decimal(price).is_finite(): errors.append(f'{label}: price must be finite')
                options=variant.get('options',{})
                if not isinstance(options,dict): errors.append(f'{label}: options must be an object');continue
                if set(options)!=set(option_values) or any(value not in option_values.get(key,set()) for key,value in options.items() if isinstance(value,str)) or any(not isinstance(value,str) for value in options.values()): errors.append(f'{label}: variant options do not match declared option values')
                combo=json.dumps(options,sort_keys=True)
                if combo in combinations: errors.append(f'{label}: duplicate variant option combination')
                combinations.add(combo)
                inventory=variant.get('inventory',{})
                if not isinstance(inventory,dict): errors.append(f'{label}: invalid inventory');continue
                if inventory.get('tracked') and (type(inventory.get('quantity')) is not int or inventory['quantity']<0): errors.append(f'{label}: tracked inventory needs nonnegative integer quantity')
            media_items=product.get('media',[])
            if not isinstance(media_items,list): errors.append(f'{label}: media must be an array');media_items=[]
            for media in media_items:
                if not isinstance(media,dict): errors.append(f'{label}: invalid media');continue
                raw_target=path.parent/str(media.get('path',''));target=raw_target.resolve()
                symlink=any(part.is_symlink() for part in [raw_target,*raw_target.parents] if part.is_relative_to(path.parent))
                if symlink or not target.is_relative_to(path.parent.resolve()) or not target.is_file(): errors.append(f'{label}: missing or escaping media path')
                if not media.get('alt'): errors.append(f'{label}: media needs alt text')
        except (HarnessError,TypeError,AttributeError) as exc: errors.append(f'{path.name}: {exc}')
    return errors

def schema_errors(value,name):
    schema=read_json(Path(__file__).with_name('schemas')/(name+'.schema.json'))
    def check(v,s,path):
        errors=[]
        types={'object':dict,'array':list,'string':str,'integer':int,'boolean':bool,'number':(int,float)}
        if 'oneOf' in s:
            matches=sum(not check(v,part,path) for part in s['oneOf'])
            if matches!=1: errors.append(path+': must match exactly one schema')
        if 'type' in s and (not isinstance(v,types[s['type']]) or s['type'] in {'integer','number'} and isinstance(v,bool)): return errors+[path+': invalid type']
        if 'const' in s and (v!=s['const'] or isinstance(v,bool)!=isinstance(s['const'],bool)): errors.append(path+': invalid constant')
        if 'enum' in s and v not in s['enum']: errors.append(path+': invalid enum')
        if isinstance(v,str):
            if len(v)<s.get('minLength',0): errors.append(path+': empty string')
            if 'pattern' in s and not re.search(s['pattern'],v): errors.append(path+': invalid pattern')
        if isinstance(v,(int,float)) and v<s.get('minimum',float('-inf')): errors.append(path+': below minimum')
        if isinstance(v,list):
            if len(v)<s.get('minItems',0): errors.append(path+': too few items')
            if s.get('uniqueItems') and len({json.dumps(x,sort_keys=True) for x in v})!=len(v): errors.append(path+': duplicate items')
            for i,item in enumerate(v): errors.extend(check(item,s.get('items',{}),path+'/'+str(i)))
        if isinstance(v,dict):
            for key in s.get('required',[]):
                if key not in v: errors.append(path+': missing '+key)
            for key,item in v.items():
                sub=s.get('properties',{}).get(key,s.get('additionalProperties',{}))
                if sub is False: errors.append(path+': unexpected '+key)
                elif isinstance(sub,dict): errors.extend(check(item,sub,path+'/'+key))
        return errors
    return check(value,schema,name)

def validate_reference_observations(root):
    """Cover exactly the moodboard files and crawled storefront pages with structured teardowns; review still judges them."""
    spec=importlib.util.spec_from_file_location('harness_reference_research',Path(__file__).with_name('reference_research.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    try: research=module.validate(root,read_json,schema_errors,digest)
    except ValueError as exc: raise HarnessError(str(exc)) from exc
    teardown=reference_teardown_module()
    root=Path(root).resolve();moodboard=root/'context/assets/moodboard'
    images=sorted(p for p in moodboard.rglob('*') if p.is_file() and not p.is_symlink() and p.suffix.lower() in MOODBOARD_IMAGE_EXTENSIONS)
    actual={p.relative_to(root).as_posix() for p in images}
    crawled=teardown.crawled_pages(research,read_json(root/'context/assets/moodboard/references/urls.json') if research else None)
    manifest_path=root/'context/design/reference-observations.json'
    if not actual and not crawled and not manifest_path.exists(): return {'schema_version':teardown.SCHEMA_VERSION,'images':[],'pages':[]}
    if manifest_path.is_symlink() or not manifest_path.is_file():
        raise HarnessError('reference observations manifest required for every moodboard image and crawled storefront page (structured teardowns)')
    manifest=read_json(manifest_path)
    if isinstance(manifest,dict) and manifest.get('schema_version')==1:
        raise HarnessError('reference-observations schema_version 1 (free-text observations) is retired; rebuild as version 2 structured teardowns per templates/reference-observations.example.json')
    errors=schema_errors(manifest,'reference-observations')
    if errors: raise HarnessError('; '.join(errors))
    entries=manifest['images'];paths=[item['path'] for item in entries]
    if actual and not entries:
        raise HarnessError('reference teardown required for every supplied moodboard image; images[] is empty but found: '+', '.join(sorted(actual)))
    if len(set(paths))!=len(paths): raise HarnessError('duplicate reference observation path')
    for relative in paths:
        target=inside(root,relative)
        if not target.is_relative_to(moodboard): raise HarnessError('reference observation path escapes moodboard: '+relative)
        if relative!=target.relative_to(root).as_posix():
            raise HarnessError('reference observation path must be an exact repository-relative path: '+relative)
    declared=set(paths)
    if declared!=actual:
        missing=', '.join(sorted(actual-declared)) or 'none';extra=', '.join(sorted(declared-actual)) or 'none'
        raise HarnessError('reference observation coverage mismatch; missing: '+missing+'; extra/stale: '+extra)
    by_path={p.relative_to(root).as_posix():p for p in images}
    for item in entries:
        if item['sha256']!=digest(by_path[item['path']].read_bytes()):
            raise HarnessError('reference observation hash mismatch: '+item['path'])
    try: return teardown.validate(manifest,crawled)
    except ValueError as exc: raise HarnessError(str(exc)) from exc

def reference_teardown_module():
    spec=importlib.util.spec_from_file_location('harness_reference_teardown',Path(__file__).with_name('reference_teardown.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module


def validate_research(root):
    """ecom-research outputs (company, competitors, conventions, brand sprint) gate design."""
    spec=importlib.util.spec_from_file_location('harness_research',Path(__file__).with_name('research.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    try: return module.validate(root,read_json,schema_errors,digest)
    except (ValueError,OSError) as exc: raise HarnessError('research: '+str(exc)) from exc


def validate_build_readiness(root, launch=False):
    spec=importlib.util.spec_from_file_location('harness_readiness',Path(__file__).with_name('readiness.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    try:
        return module.validate(root, schema_errors, inside, read_json, launch=launch)
    except (ValueError, OSError) as exc:
        raise HarnessError(str(exc)) from exc


def validate_assets(root, require=False):
    """ecom-assets gate: factual PDP truth, art-directed provenance/QA records and no visible provenance captions."""
    spec=importlib.util.spec_from_file_location('harness_assets',Path(__file__).with_name('assets.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    try: return module.validate(root, schema_errors, inside, read_json, require=require)
    except (ValueError, OSError, KeyError, TypeError) as exc: raise HarnessError('asset gate: '+str(exc)) from exc


def validate_stage_assets(root,stage):
    """The asset gate cannot be skipped by deleting the manifest: verify/release always require it,
    implement (and review) require it as soon as context/media/asset-brief.json exists."""
    stage=normalize_stage(stage)
    if stage in {'verify','release'}: return validate_assets(root,require=True)
    if STAGES.index(stage)>=STAGES.index('implement'): return validate_assets(root,require=(Path(root)/'context/media/asset-brief.json').is_file())
    return None

def quality_module():
    """One shared quality module per process (crawl_manifest.py loads the same instance)."""
    path=Path(__file__).with_name('quality.py').resolve();module=sys.modules.get('harness_quality')
    if module is None or not getattr(module,'__file__',None) or Path(module.__file__).resolve()!=path:
        spec=importlib.util.spec_from_file_location('harness_quality',path)
        module=importlib.util.module_from_spec(spec);sys.modules['harness_quality']=module;spec.loader.exec_module(module)
    return module

def design_record_module():
    spec=importlib.util.spec_from_file_location('harness_design_record',Path(__file__).with_name('design_record.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def design_section(root,name):
    """Merged design-record section, or the deprecated legacy file for one version."""
    try:return design_record_module().section(root,name,read_json)
    except ValueError as exc:raise HarnessError(str(exc)) from exc

def validate_design_signature(root,approval_time=True):
    """Approval happens against running client theme code: signature diff, preview hashes, concept pick."""
    try:return design_record_module().validate_signature(root,schema_errors,quality_module().approval,approval_time=approval_time)
    except (ValueError,OSError,KeyError,TypeError) as exc:raise HarnessError('design signature: '+str(exc)) from exc

def validate_quality(root,phase='design',approved=False):
    try:return quality_module().validate(root,phase,source_fingerprint=fingerprint(root),input_fingerprint=input_fingerprint(root),approved=approved)
    except (ValueError,OSError,KeyError,TypeError,AttributeError) as exc:raise HarnessError('quality acceptance: '+str(exc)) from exc

def validate_signature_regions(contract):
    """The configured starter composition is a failing outcome: every client gets a signature system."""
    signature=[c for c in contract['components'] if c.get('region')=='signature' or c.get('signature') is True]
    if not signature:
        raise HarnessError('design needs at least one signature region (region "signature" with approach custom or extend); a configured starter composition is a failing outcome')
    for component in signature:
        if component['approach'] not in {'custom','extend'}:
            raise HarnessError('signature region must be custom or extend, not '+component['approach']+': '+component['id'])

SIGNATURE_MIN_CHOICES=5
SIGNATURE_PLACEHOLDER=re.compile(r'\b(tbd|tbc|todo|placeholder|lorem|replace)\b|\?',re.I)
SIGNATURE_VAGUE={'neutral','clean','modern','minimal','minimalist','simple','elegant','premium','luxury','luxurious','bold','playful','warm','cool','fresh','classic','timeless','subtle','refined','sleek','soft','contemporary','editorial','tasteful','stylish','beautiful','nice','vibrant','bright','muted','calm','quiet','fun','friendly','approachable','sophisticated','default','standard','generic','basic','normal','typical','brand','branded','appropriate','consistent','balanced','harmonious','expressive','distinctive','unique','custom','good','strong','light','dark','pastel','earthy','natural','organic','airy','crisp','polished','understated','considered','curated','high','end','quality'}
SIGNATURE_FILLER={'a','an','the','and','or','with','of','for','in','on','to','very','more','less','some','style','styled','look','feel','vibe','aesthetic','palette','colour','colours','color','colors','tone','tones','scheme','type','typography','font','fonts','face','typeface','sans','serif','shape','shapes','corners','motif','motifs','card','cards','tile','tiles','hero','scene','image','images','imagery','photo','photos','photography','motion','animation','animations','transitions','layout','design','treatment','language','system','elements','accent','accents','overall','throughout','n','none','na','tba'}
SIGNATURE_COLOR=re.compile(r'#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(|var\(--[\w-]+\)',re.I)

def validate_signature_system(contract):
    """Require a committed, concrete art-direction system (ART-DIRECTION.md section 4)."""
    choices=contract['signature_system']['choices']
    elements=[c['element'] for c in choices]
    if len(set(elements))!=len(elements): raise HarnessError('duplicate signature system element')
    if len(elements)<SIGNATURE_MIN_CHOICES:
        raise HarnessError('signature system needs at least '+str(SIGNATURE_MIN_CHOICES)+' committed choices; see ART-DIRECTION.md')
    for choice in choices:
        value=choice['value'];element=choice['element']
        if SIGNATURE_PLACEHOLDER.search(value):
            raise HarnessError('signature system '+element+' is a placeholder; commit a concrete value')
        words=re.findall(r"[a-z0-9#%.()\-]+",value.lower().replace('/',' '))
        concrete=[w for w in words if w.strip('.-()') and w.strip('.-()') not in SIGNATURE_VAGUE|SIGNATURE_FILLER]
        if len(concrete)<2:
            raise HarnessError('signature system '+element+' is an adjective, not a concrete value: '+value)
        if element=='palette_roles' and len(SIGNATURE_COLOR.findall(value))<3:
            raise HarnessError('signature system palette_roles needs at least three concrete color values with roles')
        if element=='recurring_motif' and len(set(choice['surfaces'])-{'global'})<3:
            raise HarnessError('signature system recurring_motif must recur on at least three page types')
    return choices

# ---- Human approvals: one owner-edited approvals.json at the client repo root. ----
# The owner changes a gate from false to true. `approvals --sync` (run by ./agency before and after every
# session) then writes a record under context/evidence/ naming the gate and the subject hashes of the work
# as it is at that moment. The gates check that record AND that its gate is still true in approvals.json.
# When the work changes after approval, sync deletes the record and sets the gate back to false.
CONCEPT_APPROVAL='context/evidence/concept-approval.json'
DESIGN_APPROVAL='context/evidence/quality/design-approval.json'
CATALOG_APPROVAL='context/evidence/catalog-approval.json'
APPROVALS_HELP=('Change a value from false to true to approve it, save the file, then run ./agency approve <client> '
                '(./agency step also picks it up). If the work changes after you approved it, it is set back to false '
                'so you can look again. Setting true back to false withdraws an approval. Claude never edits this file.')
APPROVALS_TEMPLATE={'how_to_approve':APPROVALS_HELP,'concept':False,'design':False,'catalog_values':False,'research_waivers':{},'seo_waiver':False}
GATE_INFO={'concept':'the concept direction you picked','design':'the finished design (theme, previews, quality plan)',
           'catalog_values':'every catalog value and photo marked public','seo_waiver':'releasing without passing the SEO gate (this exact source)',
           'research_waivers':'a reference site Claude could not capture'}

def write_approvals(root,data):
    path=Path(root)/quality_module().APPROVALS_FILE
    fd,temp=tempfile.mkstemp(prefix='.'+path.name+'.',dir=path.parent)
    try:
        with os.fdopen(fd,'w') as stream: json.dump(data,stream,indent=2,ensure_ascii=False);stream.write('\n')
        os.replace(temp,path)
    finally:
        if os.path.exists(temp): os.unlink(temp)

def record_approval(root,gate,subjects,out,extra=None,reviewer='owner'):
    """Write the evidence record for a gate the owner set to true in approvals.json."""
    q=quality_module();root=Path(root);target=inside(root,out)
    if not target.is_relative_to((root/'context/evidence').resolve()) or target.suffix!='.json': raise HarnessError('approval records are .json files under context/evidence')
    if q.gate_value(q.read_approvals(root),gate) is not True: raise HarnessError('gate '+q.gate_label(gate)+' is not true in '+q.APPROVALS_FILE+'; only the owner sets it')
    if not subjects or not all(isinstance(x,str) and re.fullmatch(r'[0-9a-f]{64}',x) for x in subjects): raise HarnessError('approval subjects must be sha256 hex values')
    record={'schema_version':1,'client_id':read_json(root/'context/project.json')['client_id'],'recorded_at':now(),'actor_kind':'human','reviewer':(reviewer or 'owner').strip() or 'owner',
            'status':'approved','subject_hashes':sorted(set(subjects)),'method':q.APPROVAL_METHOD,'gate':list(gate),**(extra or {})}
    atomic_json(target,record)
    return {'path':out,'sha256':digest(target.read_bytes())}

def _approval_record(root,out,gate):
    """The approvals.json-backed record at `out` for `gate`, or None (missing, legacy or for another gate)."""
    path=Path(root)/out
    if not path.is_file(): return None
    try: record=read_json(path)
    except HarnessError: return None
    return record if record.get('method')==quality_module().APPROVAL_METHOD and record.get('gate')==list(gate) else None

def waiver_subjects(root,site_id=None):
    """Subject hash of each research waiver entry (its content without the approval reference)."""
    try: return crawl_manifest_module().waiver_subjects(root,read_json,schema_errors,site_id)
    except ValueError as exc: raise HarnessError(str(exc)) from exc

def crawl_manifest_module():
    spec=importlib.util.spec_from_file_location('harness_crawl_manifest_cli',Path(__file__).with_name('crawl_manifest.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

# Each gate: subjects(root) -> (subject hashes, extra record fields) or raises _NotReady; link(root, ref|None) points the work at its record.
class _NotReady(Exception): pass

def _concept_subjects(root):
    dr=design_record_module();path=Path(root)/dr.CONCEPT
    if not path.is_file(): raise _NotReady('no concept yet: run the concept step')
    concept=read_json(path)
    if not (concept.get('selection') or {}).get('direction_id'): raise _NotReady('no direction picked yet: run the pick step')
    return [dr.concept_subject(concept)],{}
def _concept_link(root,ref):
    dr=design_record_module();path=Path(root)/dr.CONCEPT
    if not path.is_file(): return
    concept=read_json(path);selection=concept.get('selection')
    if not isinstance(selection,dict) or selection.get('approval')==ref or (ref is None and 'approval' not in selection): return
    if ref is None: selection.pop('approval',None)
    else: selection['approval']=ref
    atomic_json(path,concept)

def _design_subjects(root):
    dr=design_record_module()
    try:
        if dr.merged(root):
            template=dr.stamp(root,dry_run=True).get('approval_template') or {}
            subjects=template.get('subject_hashes') or []
            if not subjects: raise _NotReady('stamp-design printed no design approval subjects')
            return subjects,({'preview':template['preview']} if 'preview' in template else {})
        return [quality_module().plan_hash(root)],{}
    except (HarnessError,ValueError,OSError,KeyError,TypeError) as exc: raise _NotReady('no design to approve yet: '+str(exc)) from exc

def _seo_subjects(root):
    result=seo_module().validate(root)
    if result['outcome']=='passed': raise _NotReady('the SEO gate passes: nothing to waive')
    if not result.get('scorecard'): raise _NotReady('no SEO audit yet: run ./agency seo <slug> audit')
    return [seo_waiver_subject(root)],{'waiver':'seo'}

def _catalog_rows(root):
    q=quality_module();path=Path(root)/q.COVERAGE
    if not path.is_file(): raise _NotReady('no catalog coverage yet: run the catalog step')
    coverage=read_json(path);rows=[]
    for product in coverage.get('products') or []:
        source=(product.get('source') or {}).get('sha256')
        for kind in ('fields','media'):
            for item in product.get(kind) or []:
                if item.get('visibility')=='public' and item.get('verification')=='approved': rows.append((source,item))
    return coverage,rows
def _catalog_subjects(root):
    _,rows=_catalog_rows(root)
    if not rows: raise _NotReady('no catalog value is marked public and approved yet')
    return sorted({x for source,item in rows for x in (source,item.get('sha256')) if isinstance(x,str)}),{}
def _catalog_link(root,ref):
    try: coverage,rows=_catalog_rows(root)
    except _NotReady: return
    changed=False
    for _,item in rows:
        if ref is None and 'approval' in item: item.pop('approval');changed=True
        elif ref is not None and item.get('approval')!=ref: item['approval']=ref;changed=True
    if changed: atomic_json(Path(root)/quality_module().COVERAGE,coverage)

def _waiver_link(root,site_id,ref):
    module=crawl_manifest_module();path=Path(root)/module.WAIVERS
    if not path.is_file(): return
    data=read_json(path);changed=False
    for waiver in data.get('waivers',[]):
        if waiver.get('site_id')!=site_id: continue
        if ref is None and 'approval' in waiver: waiver.pop('approval');changed=True
        elif ref is not None and waiver.get('approval')!=ref: waiver['approval']=ref;changed=True
    if changed: atomic_json(path,data)

def _gates(root):
    """[(gate path, record path, subjects fn, link fn)] for every approval point of this client."""
    gates=[(['concept'],CONCEPT_APPROVAL,_concept_subjects,_concept_link),
           (['design'],DESIGN_APPROVAL,_design_subjects,lambda r,ref:None),
           (['catalog_values'],CATALOG_APPROVAL,_catalog_subjects,_catalog_link),
           (['seo_waiver'],SEO_WAIVER,_seo_subjects,lambda r,ref:None)]
    try: sites=sorted({row['site_id'] for row in waiver_subjects(root)})
    except HarnessError: sites=[]
    for site in sites:
        def subjects(r,site=site):
            found=[x['subject'] for x in waiver_subjects(r,site)]
            if not found: raise _NotReady('no waiver entry for '+site)
            return found,{'waiver_site_id':site}
        gates.append((['research_waivers',site],'context/evidence/research/waiver-'+site+'.json',subjects,lambda r,ref,site=site:_waiver_link(r,site,ref)))
    return gates

def _legacy_covers(root,out,subjects_fn):
    """True when an older signed record at `out` already covers the current work (seeds approvals.json once)."""
    path=Path(root)/out
    if not path.is_file(): return False
    try: record=read_json(path);subjects,_=subjects_fn(root)
    except (HarnessError,_NotReady): return False
    return record.get('method')=='ssh-signature' and record.get('status')=='approved' and set(subjects)<=set(record.get('subject_hashes') or [])

def approvals(root,sync=False,reviewer='owner'):
    """Create approvals.json when missing, then report (and with sync, apply) every gate."""
    q=quality_module();root=Path(root);path=q.approvals_path(root);created=False
    if path.is_symlink(): raise HarnessError(q.APPROVALS_FILE+' must be a regular file')
    if not path.is_file():
        data=json.loads(json.dumps(APPROVALS_TEMPLATE))
        for gate,out,subjects_fn,_ in _gates(root):
            if len(gate)==1 and _legacy_covers(root,out,subjects_fn): data[gate[0]]=True
        write_approvals(root,data);created=True
    data=q.read_approvals(root);dirty=False;rows=[]
    for key,value in APPROVALS_TEMPLATE.items():
        if key not in data: data[key]=json.loads(json.dumps(value));dirty=True
    if not isinstance(data.get('research_waivers'),dict): data['research_waivers']={};dirty=True
    gates=_gates(root);sites={g[0][1] for g in gates if g[0][0]=='research_waivers'}
    for site in [s for s in data['research_waivers'] if s not in sites]: data['research_waivers'].pop(site);dirty=True
    for gate,out,subjects_fn,link in gates:
        if gate[0]=='research_waivers' and gate[1] not in data['research_waivers']:
            data['research_waivers'][gate[1]]=_legacy_covers(root,out,subjects_fn);dirty=True
        value=q.gate_value(data,gate);label=q.gate_label(gate)
        what=GATE_INFO.get(gate[0],'')+((': '+gate[1]) if len(gate)>1 else '')
        try: subjects,extra=subjects_fn(root);reason=None
        except _NotReady as exc: subjects,extra,reason=None,{},str(exc)
        record=_approval_record(root,out,gate)
        if value is not True:
            if value is not False: rows.append({'gate':label,'state':'invalid','what':what,'note':'use true or false'});continue
            if sync and record is not None: (Path(root)/out).unlink();link(root,None)
            rows.append({'gate':label,'state':'ready for your review' if reason is None else 'not ready','what':what,**({'note':reason} if reason else {})});continue
        if subjects is None:
            if sync:
                q_set(data,gate,False);dirty=True
                if record is not None: (Path(root)/out).unlink();link(root,None)
            rows.append({'gate':label,'state':'reset to false' if sync else 'nothing to approve yet','what':what,'note':reason});continue
        if record is not None and set(subjects)<=set(record.get('subject_hashes') or []):
            if sync: link(root,{'path':out,'sha256':digest((Path(root)/out).read_bytes())})
            rows.append({'gate':label,'state':'approved','what':what,'approved_at':record.get('recorded_at')});continue
        if record is not None:
            if sync:
                (Path(root)/out).unlink();link(root,None);q_set(data,gate,False);dirty=True
            rows.append({'gate':label,'state':'reset to false' if sync else 'changed since approval','what':what,
                         'note':'the work changed after you approved it: review it again, then set it to true'});continue
        if not sync:
            rows.append({'gate':label,'state':'approved, not recorded yet','what':what,'note':'run ./agency approve to record it'});continue
        if dirty: write_approvals(root,data);dirty=False
        ref=record_approval(root,gate,subjects,out,extra,reviewer);link(root,ref)
        rows.append({'gate':label,'state':'approved','what':what,'approved_at':read_json(Path(root)/out)['recorded_at'],'note':'recorded now'})
    if dirty: write_approvals(root,data)
    return {'file':q.APPROVALS_FILE,'created':created,'synced':sync,'gates':rows,
            'note':'Only the owner edits '+q.APPROVALS_FILE+'. Agents stop and ask the owner to set a gate to true.'}

def q_set(data,gate,value):
    node=data
    for key in gate[:-1]: node=node.setdefault(key,{})
    node[gate[-1]]=value

def init_runner_key(root):
    import secrets
    q=quality_module();path=Path((os.environ.get(q.RUNNER_KEY_FILE_ENV) if q.in_ci() else None) or q.config_dir()/'runner.key').expanduser()
    if path.resolve().is_relative_to(Path(root).resolve()): raise HarnessError('runner key must live outside the client repository')
    if path.exists(): raise HarnessError('runner key already exists: '+str(path))
    path.parent.mkdir(parents=True,exist_ok=True)
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    key=secrets.token_hex(32).encode()
    with os.fdopen(fd,'wb') as stream: stream.write(key+b'\n')
    return {'outcome':'created','path':str(path),'key_id':q.key_id(key)}

def validate_design_contract(root, implemented=False):
    """Validate design accountability, not visual quality; evidence review supplies that."""
    root=Path(root)
    validate_reference_observations(root)
    validate_build_readiness(root)
    contract=design_section(root,'design')
    errors=schema_errors(contract,'client-design')
    if errors: raise HarnessError('; '.join(errors))
    if contract['client_id']!=read_json(root/'context/project.json')['client_id']:
        raise HarnessError('design client identity mismatch')
    validate_signature_system(contract)
    requirements={r['id'] for r in read_json(root/'context/requirements.json') if r.get('status')!='excluded'}
    decisions=contract['direction']['decisions']
    if len({d['dimension'] for d in decisions}-{'color'})<2:
        raise HarnessError('design needs at least two non-color dimensions; a palette swap is insufficient')
    if any(not set(d['requirement_ids'])<=requirements for d in decisions):
        raise HarnessError('design decision references unknown/excluded requirements')
    ids=[c['id'] for c in contract['components']]
    if len(set(ids))!=len(ids): raise HarnessError('duplicate design component mapping')
    validate_signature_regions(contract)
    for component in contract['components']:
        if not component['parameters']: raise HarnessError('design component needs explicit parameters')
        if (implemented or component['approach']!='custom') and not inside(root,component['source']).is_file():
            raise HarnessError('design component source missing; implement reusable extension before approval: '+component['source'])
        source=inside(root,component['source'])
        if source.name=='component.json' and source.is_file():
            manifest=read_json(source)
            props=manifest.get('props',[])
            specs={p['name']:p for p in props} if isinstance(props,list) else props
            slots=manifest.get('slots',{})
            specs={**specs,**({p['name']:p for p in slots} if isinstance(slots,list) else slots)}
            for key,value in component['parameters'].items():
                if key not in specs: raise HarnessError('unsupported component parameter: '+key)
                spec=specs[key]
                if spec.get('values') and value not in spec['values']:
                    raise HarnessError('unsupported component parameter value: '+key)
                types={'string':str,'boolean':bool,'integer':int,'number':(int,float),'object':dict,'array':list}
                expected=spec.get('type')
                if expected in types and (not isinstance(value,types[expected]) or expected in {'integer','number'} and isinstance(value,bool)):
                    raise HarnessError('invalid component parameter type: '+key)
    if not {'default','loading','empty','error','focus','disabled'}<=set(contract['states']):
        raise HarnessError('design state coverage incomplete')
    if not {'mobile','desktop'}<=set(contract['responsive']):
        raise HarnessError('design responsive coverage incomplete')
    if contract['figma']['status']=='requested':
        raise HarnessError('requested Figma deliverable is still pending')
    return contract

STAGE_OUTPUTS={
 'explore':['knowledge/index.json'], 'intake':['intake-coverage.json','client-profile.json','questions.md'],
 'catalog':['catalog/validation.json','catalog/import-plan.json','catalog/coverage.json'], 'scope':['feature-matrix.json','composition.json'],
 'marketplace':['services/marketplace-decisions.json'], 'scaffold':['bootstrap.json'],
 # The design record (merged design-record.json, or the deprecated client-design/quality-plan/build-readiness trio) is added by design_outputs().
 'design':['design/brief.md','design/tokens.json','design/page-map.json','design/component-map.json','design/state-matrix.md','design/asset-plan.md'],
 'admin-model':['design/editability.json'], 'plan':['test-plan.md'],
 'review':['review.json'], 'verify':['acceptance.json'], 'release':['release-manifest.json']}

def design_outputs(root,stage):
    return STAGE_OUTPUTS.get(stage,[])+(design_record_module().outputs(root) if stage=='design' else [])

def validate_catalog_gate(root, launch=False, require_readiness=False):
    """Allow an explicit product prototype while retaining a strict launch gate."""
    result=read_json(Path(root)/'context/catalog/validation.json')
    outcome=result.get('outcome');scope=result.get('scope')
    if scope not in {'product','non-product'}: raise HarnessError('catalog needs product or non-product scope')
    if scope=='non-product' and not result.get('rationale'): raise HarnessError('non-product catalog needs rationale')
    if outcome=='passed': return result
    if launch: raise HarnessError('public verification requires a passed production catalog')
    if outcome!='prototype' or scope!='product' or result.get('prototype_only') is not True or result.get('harness_product_schema_outcome')!='passed' or not result.get('blocking_reasons'):
        raise HarnessError('catalog needs passed outcome or an explicit product prototype with blockers')
    errors=validate_products(root)
    if errors: raise HarnessError('prototype catalog has invalid products: '+('; '.join(errors[:3])))
    try: readiness=design_section(root,'readiness')
    except HarnessError:
        if require_readiness: raise HarnessError('prototype catalog needs build readiness')
        readiness=None
    if readiness is not None and readiness.get('target')!='prototype':
        raise HarnessError('prototype catalog needs prototype build readiness')
    return result

def validate_stage_outputs(root,stage,approval=True):
    for path in design_outputs(root,stage):
        target=inside(root,'context/'+path)
        if not target.is_file() or not target.stat().st_size: raise HarnessError('stage output missing: context/'+path)
    if stage=='design':
        validate_research(root)
        validate_design_contract(root)
        validate_quality(root,'design',approved=True)
        validate_design_signature(root,approval_time=approval)
        catalog_path=Path(root)/'context/catalog/validation.json'
        if catalog_path.is_file() and read_json(catalog_path).get('outcome')=='prototype':
            validate_catalog_gate(root, require_readiness=True)
    if stage=='explore' and not inventory_module().check(root)['fresh']: raise HarnessError('exploration inventory is stale; scan and reconcile source')
    if stage=='intake':
        coverage=read_json(Path(root)/'context/intake-coverage.json')
        covered={item.get('path'):item for item in coverage.get('sources',[])}
        inputs=[p for p in (Path(root)/'context/intake').rglob('*') if p.is_file() and p.name not in {'coverage.json','.gitkeep','README.md'}]
        if not inputs: raise HarnessError('intake has no client documents')
        for source in inputs:
            rel=source.relative_to(root).as_posix();item=covered.get(rel,{})
            if item.get('sha256')!=digest(source.read_bytes()) or not item.get('sections') or item.get('status')!='read': raise HarnessError('intake source incompletely covered: '+rel)
    if stage=='scope':
        matrix=read_json(Path(root)/'context/feature-matrix.json')
        rows=matrix.get('requirements',[]) if isinstance(matrix,dict) else matrix
        ids={r['id'] for r in read_json(Path(root)/'context/requirements.json')}
        if not isinstance(rows,list) or {r.get('requirement_id') for r in rows}!=ids: raise HarnessError('scope must classify every requirement')
        composition=read_json(Path(root)/'context/composition.json')
        if not isinstance(composition.get('services'),list): raise HarnessError('composition needs services array (empty only when no additional services selected)')
        service_ids=set()
        for service in composition['services']:
            if not isinstance(service,dict) or not service.get('id') or service['id'] in service_ids or not service.get('requirement_ids') or not set(service['requirement_ids'])<=ids: raise HarnessError('invalid/duplicate selected service contract')
            if not isinstance(service.get('acceptance_checks'),list) or not {'activate','positive','negative'}<=set(service['acceptance_checks']): raise HarnessError('service needs activation/positive/negative acceptance check IDs')
            excluded={r['id'] for r in read_json(Path(root)/'context/requirements.json') if r.get('status')=='excluded'}
            if service.get('status')=='excluded' and (not service.get('rationale') or not set(service['requirement_ids'])<=excluded): raise HarnessError('cannot exclude a selected required service')
            service_ids.add(service['id'])
        for row in rows:
            requirement=next(r for r in read_json(Path(root)/'context/requirements.json') if r['id']==row['requirement_id'])
            if row.get('approach')=='unsupported' and not (requirement.get('status')=='blocked' or requirement.get('status')=='excluded' and requirement.get('rationale')): raise HarnessError('unsupported requirement must be blocked or explicitly excluded')
            if row.get('approach') not in {'reuse','configure','third-party','extend','custom','external','unsupported'} or not row.get('acceptance'): raise HarnessError('scope needs approach and acceptance')
    if stage in {'plan','test','implement','review','verify','release'}:
        for task in read_json(Path(root)/'context/tasks.json'):
            if task.get('status')=='excluded': continue
            for key in ['owned_paths','acceptance_checks','surfaces']:
                if not isinstance(task.get(key),list) or not task[key] or not all(isinstance(value,str) and value for value in task[key]): raise HarnessError('planned task needs '+key+': '+task['id'])
            for path in task['owned_paths']: inside(root,path)
    if stage=='catalog':
        validate_catalog_gate(root)
        validate_quality(root,'catalog')
    if stage=='marketplace':
        decisions=read_json(Path(root)/'context/services/marketplace-decisions.json')
        if not isinstance(decisions,dict) or not decisions.get('decisions'): raise HarnessError('marketplace needs decisions, including native-only rationale')
        requirements=read_json(Path(root)/'context/requirements.json')
        selected_ids={r['id'] for r in requirements if r.get('status')!='excluded'}
        if not selected_ids<=set(r for decision in decisions['decisions'] for r in decision.get('requirement_ids',[])): raise HarnessError('marketplace decisions omit selected requirements')
        for requirement in requirements:
            if requirement.get('provider_id') and not any(requirement['id'] in decision.get('requirement_ids',[]) and decision.get('provider_id')==requirement['provider_id'] for decision in decisions['decisions']): raise HarnessError('marketplace decision substitutes explicitly required provider')
        for decision in decisions['decisions']:
            if not all(decision.get(k) for k in ['requirement_ids','rationale','selected','checked_at']): raise HarnessError('incomplete marketplace decision')
            if decision['selected'] not in {'native','custom'} and not all(decision.get(k) for k in ['official_sources','mandatory_coverage','cost_model','compatibility']): raise HarnessError('third-party decision lacks source/fit/cost/compatibility')
    if stage in {'verify','release'}:
        validate_stage_outputs(root,'scope')
        validate_stage_outputs(root,'marketplace')
        acceptance=read_json(Path(root)/'context/acceptance.json')
        requirements=read_json(Path(root)/'context/requirements.json')
        selected={r['id'] for r in requirements if r.get('status')!='excluded'}
        if not selected<=set(acceptance.get('requirement_ids',[])): raise HarnessError('integrated acceptance omits selected requirements')
        surfaces={surface for r in requirements if r.get('status')!='excluded' for surface in r.get('surfaces',[])}
        if not surfaces<=set(acceptance.get('surfaces',[])) or 'web' not in acceptance.get('surfaces',[]): raise HarnessError('integrated acceptance omits selected surfaces/responsive web')
        expected_services={service['id'] for service in read_json(Path(root)/'context/composition.json').get('services',[]) if service.get('status')!='excluded'}
        if expected_services!={service.get('id') for service in acceptance.get('services',[])}: raise HarnessError('integrated acceptance omits selected services')
        for service in acceptance.get('services',[]):
            if service.get('status')!='verified' or not all(service.get(k) for k in ['id','environment_id','evidence']): raise HarnessError('selected service not activated/verified')
            contract=next(item for item in read_json(Path(root)/'context/composition.json')['services'] if item['id']==service['id'])
            record=validate_evidence(root,service['evidence'],'verify',required_checks=contract['acceptance_checks'])
            if service['id'] not in record.get('service_ids',[]) or not set(contract['requirement_ids'])<=set(record.get('requirement_ids',[])) or service['environment_id']!=record['environment_id']: raise HarnessError('service evidence subject/environment mismatch')
    if stage=='implement':validate_quality(root,'implementation')
    if stage in {'review','verify','release'}:
        validate_quality(root,'review')
        review=read_json(Path(root)/'context/review.json')
        if not review.get('reviewer_id') or review.get('independent') is not True: raise HarnessError('independent reviewer identity required')
        if any(f.get('status')!='resolved' and f.get('severity') in {'P0','P1','critical','high'} for f in review.get('findings',[])): raise HarnessError('unresolved blocking review findings')
    if stage=='release':
        manifest=read_json(Path(root)/'context/release-manifest.json')
        if manifest.get('environment_id')!=read_json(Path(root)/'context/project.json').get('environment_id',read_json(Path(root)/'context/project.json')['client_id']+'-local'): raise HarnessError('release target environment mismatch')
        if manifest.get('status')!='released' or not all(manifest.get(k) for k in ['deployment_id','environment_id','rollback_evidence','postdeploy_evidence','operator']): raise HarnessError('release needs deployed identity, operator, rollback and postdeploy proof')
        for key in ['rollback_evidence','postdeploy_evidence']:
            record=validate_evidence(root,manifest[key],'release',required_checks=[key.removesuffix('_evidence')])
            if record.get('deployment_id')!=manifest['deployment_id']: raise HarnessError('release proof deployment mismatch')

def write_packet(root,state):
    tasks=read_json(Path(root)/'context/tasks.json')
    passed={t['id'] for t in tasks if t.get('status')=='passed'}
    ready=[t for t in tasks if t.get('status') not in {'passed','excluded','blocked'} and set(t.get('depends_on',[]))<=passed]
    atomic_json(Path(root)/'context/state/next-task.json',{'client_id':state['client_id'],'revision':state['revision'],'source_fingerprint':state['source_fingerprint'],'next_stage':next((s for s in STAGES if state['stages'][s]['status']!='passed'),None),'ready_tasks':ready[:3],'read':['context/session-notes.md','context/questions.md'],'note':'Retrieve only inventory records and owning source for the selected task.'})

def validate(root):
    errors=[]
    try:
        project=read_json(Path(root)/'context/project.json')
        if project.get('schema_version')!=1 or project.get('platform') not in {'shopify','wordpress'} or not project.get('client_id'): errors.append('project identity/schema invalid')
        state=read_state(root)
        if state.get('client_id')!=project.get('client_id'): errors.append('state/client identity mismatch')
        if any(state.get('stages',{}).get(s,{}).get('status') not in STATUSES for s in STAGES): errors.append('stage state invalid')
        requirements=read_json(Path(root)/'context/requirements.json'); tasks=read_json(Path(root)/'context/tasks.json')
        errors.extend(schema_errors(requirements,'requirements'))
        errors.extend(schema_errors(tasks,'tasks'))
        if not isinstance(requirements,list) or not isinstance(tasks,list): raise HarnessError('requirements and tasks must be arrays')
        req_ids=set();task_ids=set()
        for req in requirements:
            if not isinstance(req,dict) or not req.get('id') or req['id'] in req_ids: errors.append('missing/duplicate requirement ID');continue
            req_ids.add(req['id'])
            if not req.get('acceptance_criteria'): errors.append(req['id']+': acceptance criteria missing')
        for task in tasks:
            if not isinstance(task,dict) or not task.get('id') or task['id'] in task_ids: errors.append('missing/duplicate task ID');continue
            task_ids.add(task['id'])
            if not task.get('requirement_ids') or not set(task['requirement_ids'])<=req_ids: errors.append(task['id']+': unknown or missing requirement IDs')
        graph={t['id']:t.get('depends_on',[]) for t in tasks if isinstance(t,dict) and t.get('id')}
        for ident,deps in graph.items():
            if not isinstance(deps,list) or not set(deps)<=task_ids: errors.append(ident+': unknown task dependency')
        if not errors:
            colors={}
            for start in graph:
                stack=[(start,False)]
                while stack:
                    ident,done=stack.pop()
                    if done: colors[ident]=2;continue
                    if colors.get(ident)==1: raise HarnessError('task dependency cycle: '+ident)
                    if colors.get(ident)==2: continue
                    colors[ident]=1;stack.append((ident,True))
                    stack.extend((dep,False) for dep in reversed(graph[ident]))
    except (HarnessError,TypeError,KeyError) as exc: errors.append(str(exc))
    errors.extend(validate_products(root))
    return errors

def signature_roots(root):
    try: platform=read_json(Path(root)/'context/project.json').get('platform')
    except (HarnessError,AttributeError): platform=None
    return SIGNATURE_ROOTS.get(platform,())

def agency_owned_errors(root,contract,fields,implemented=False):
    """Agency-owned art direction needs an owner, in-layer source paths and a rationale, not an admin editor."""
    entries=contract.get('agency_owned',[]);errors=[];paths=[]
    if not isinstance(entries,list): return ['agency_owned must be an array'],paths
    roots=signature_roots(root);seen=set()
    field_ids={f.get('id') for f in fields if isinstance(f,dict)} if isinstance(fields,list) else set()
    for entry in entries:
        if not isinstance(entry,dict): errors.append('invalid agency_owned entry');continue
        ident=entry.get('id','unknown')
        if ident in seen: errors.append(ident+': duplicate agency_owned ID')
        seen.add(ident)
        if ident in field_ids: errors.append(ident+': ID is declared as both merchant content and agency_owned')
        if entry.get('owner')!='agency': errors.append(ident+': agency_owned owner must be "agency"')
        for key in ['category','rationale','paths']:
            if not entry.get(key): errors.append(ident+': missing '+key)
        for linked in entry.get('merchant_field_ids',[]) if isinstance(entry.get('merchant_field_ids'),list) else []:
            if linked not in field_ids: errors.append(ident+': unknown merchant field '+str(linked))
        if not isinstance(entry.get('paths'),list): continue
        for path in entry['paths']:
            try: target=inside(root,path)
            except HarnessError as exc: errors.append(str(exc));continue
            rel=target.relative_to(Path(root).resolve()).as_posix()
            if not isinstance(path,str) or rel!=path.rstrip('/'): errors.append(ident+': agency_owned path must be an exact repository-relative path: '+str(path));continue
            if not any(pattern.match(rel+'/') for pattern in roots): errors.append(ident+': agency_owned path outside the per-client signature layer: '+path);continue
            if implemented and not target.exists(): errors.append(ident+': agency_owned path missing '+path)
            paths.append(rel)
    return errors,paths

def agency_owned_files(root,paths):
    root=Path(root).resolve();found=set()
    for rel in paths:
        target=root/rel
        candidates=[target] if target.is_file() else sorted(target.rglob('*')) if target.is_dir() else []
        for path in candidates:
            if path.is_file() and not path.is_symlink() and path.suffix.lower() in SIGNATURE_SCAN_EXTENSIONS: found.add(path)
    return sorted(found)

def validate_editability_plan(root):
    """Check the model before implementation; consumer files may be planned."""
    errors=[]
    try:
        contract=read_json(Path(root)/'context/design/editability.json')
        fields=contract.get('fields',[])
        errors.extend(schema_errors(contract,'editability'))
        if not isinstance(fields,list) or not fields: return ['editability fields must be nonempty']
        req_ids={r['id'] for r in read_json(Path(root)/'context/requirements.json')}
        seen=set()
        for field in fields:
            if not isinstance(field,dict): errors.append('invalid editability field');continue
            ident=field.get('id','unknown')
            if ident in seen: errors.append(ident+': duplicate field ID')
            seen.add(ident)
            for key in ['id','requirement_id','source_of_truth','admin_surface','read_paths','kind']:
                if not field.get(key): errors.append(ident+': missing '+key)
            if field.get('requirement_id') not in req_ids: errors.append(ident+': unknown requirement')
            if not isinstance(field.get('read_paths'),list): errors.append(ident+': read_paths must be an array');continue
            for path in field['read_paths']: inside(root,path)
        errors.extend(agency_owned_errors(root,contract,fields)[0])
    except (HarnessError,TypeError,KeyError,AttributeError) as exc: errors.append(str(exc))
    return errors

def audit_editability(root):
    root=Path(root).resolve(); errors=[]; findings=[]; fields=[]; agency_paths=[]; claims=[]
    try:
        contract=read_json(root/'context/design/editability.json');fields=contract.get('fields',[])
        if not isinstance(fields,list) or not fields: errors.append('editability fields must be nonempty')
        requirements=read_json(root/'context/requirements.json'); req_ids={r['id'] for r in requirements}
        allowed={(e.get('path'),e.get('line'),e.get('sha256')) for e in contract.get('exceptions',[]) if e.get('reason') and e.get('category')=='engineering-invariant'}
        errors.extend(validate_editability_plan(root))
        seen=set()
        for field in fields:
            if not isinstance(field,dict): errors.append('invalid editability field');continue
            ident=field.get('id','unknown')
            if ident in seen: errors.append(ident+': duplicate field ID')
            seen.add(ident)
            for key in ['id','requirement_id','source_of_truth','admin_surface','read_paths','kind']:
                if not field.get(key): errors.append(ident+': missing '+key)
            if field.get('requirement_id') not in req_ids: errors.append(ident+': unknown requirement')
            for path in field.get('read_paths',[]):
                try:
                    source=inside(root,path)
                    if not source.is_file(): errors.append(ident+': read path missing '+path)
                except HarnessError as exc: errors.append(str(exc))
        agency_errors,agency_paths=agency_owned_errors(root,contract,fields,implemented=True)
        errors.extend(e for e in agency_errors if e not in errors)
        owned=lambda rel: any(rel==p or rel.startswith(p+'/') for p in agency_paths)
        # Agency-owned art direction may carry colors/URLs (SVG namespaces, font files) but never content claims.
        for path in agency_owned_files(root,agency_paths):
            rel=path.relative_to(root).as_posix()
            for number,line in enumerate(path.read_text(errors='replace').splitlines(),1):
                if CONTENT_CLAIM.search(line): claims.append({'path':rel,'line':number,'reasons':['content claim in agency-owned layer']})
        if claims: errors.append('agency-owned art direction cannot carry content claims; move reviews/ratings/prices/offers/urgency/signup copy to merchant content backed by real data')
        # Heuristic catches candidate presentation literals; not a proof of editability.
        literals=contract.get('forbidden_literals',[])
        for path in source_files(root):
            rel=path.relative_to(root).as_posix()
            if rel.startswith(('.agents/','.github/','tests/','docs/')) or path.suffix not in {'.tsx','.jsx','.php','.css','.html','.ts','.js','.json','.svg','.mjs','.phtml','.yaml','.yml','.toml','.txt','.graphql','.gql','.prisma','.sh'}: continue
            if '.test.' in path.name or '.spec.' in path.name: continue
            for number,line in enumerate(path.read_text(errors='replace').splitlines(),1):
                reasons=[]
                if re.search(r'#[0-9a-fA-F]{3,8}\b',line): reasons.append('literal color')
                if re.search(r'https?://[^\s\"\'<>]+',line): reasons.append('literal URL')
                if re.search(r'>\s*[A-Za-z][A-Za-z ,.!?]{3,}\s*<',line): reasons.append('literal presentation text')
                if any(isinstance(value,str) and value and value in line for value in literals): reasons.append('client-owned literal')
                if owned(rel): reasons=[r for r in reasons if r not in {'literal color','literal URL'}]
                if reasons and (rel,number,digest(line.encode())) not in allowed: findings.append({'path':rel,'line':number,'reasons':reasons})
        if findings: errors.append('unreviewed literal candidates require removal or precise engineering-invariant exceptions')
    except (HarnessError,KeyError,TypeError) as exc: errors.append(str(exc))
    layers={'contract':{'outcome':'passed' if not errors else 'failed','errors':errors,'findings':findings+claims}}
    for layer in ['admin_roundtrip','visual_regression']:
        failures=[]
        for field in fields:
            if not isinstance(field,dict): continue
            evidence=field.get('verification',{}).get(layer)
            if not evidence: failures.append(field.get('id','unknown')+': missing '+layer+' evidence');continue
            try:
                record=validate_evidence(root,evidence, required_checks=['save','reload','denied_role','invalid_input'] if layer=='admin_roundtrip' else ['before','after','revert','cache','source_unchanged'])
                required_surfaces=set(field.get('surfaces',[]))
                if not required_surfaces or not required_surfaces<=set(record.get('surfaces',[])): raise HarnessError('field surface coverage missing')
                if record.get('field_id')!=field.get('id') or record.get('verification_kind')!=layer: raise HarnessError('field/kind mismatch')
            except HarnessError as exc: failures.append(field.get('id','unknown')+': '+str(exc))
        if not fields: failures.append('no fields declared')
        layers[layer]={'outcome':'passed' if not failures else 'blocked','errors':failures}
    agency={'paths':agency_paths,'exempt_from':['admin_surface','source_of_truth','read_paths','admin_roundtrip','visual_regression'],'still_checked':['owner','signature-layer path','content claims','presentation text','client-owned literals']}
    return {'schema_version':1,'source_fingerprint':fingerprint(root),'outcome':'passed' if all(x['outcome']=='passed' for x in layers.values()) else 'blocked','layers':layers,'agency_owned':agency,'limitation':'Static matching is heuristic; real admin-save/publish, reload/cache invalidation and cross-device evidence must be recorded by the executing agent.'}

def checkpoint(root,stage,status,evidence=None):
    stage=normalize_stage(stage)
    if status not in STATUSES: raise HarnessError('invalid status')
    with state_lock(root):
        state=read_state(root)
        reconcile_checkpoint_inputs(root,state)
        if status=='passed':
            if not evidence: raise HarnessError('passing a stage requires evidence')
            required_checks = ['audience-fit','brand-differentiation','parameter-contracts','responsive-states'] if stage=='design' else ['client-design-match','responsive-states'] if stage in {'verify','release'} else None
            validate_evidence(root,evidence,stage,required_checks=required_checks)
            earlier=STAGES[:STAGES.index(stage)]
            for prior in earlier:
                entry=state['stages'][prior]
                if entry.get('evidence'):
                    if entry.get('evidence_sha256')!=digest(inside(root,entry['evidence']).read_bytes()): raise HarnessError('prerequisite evidence record changed: '+prior)
                    validate_evidence(root,entry['evidence'],prior,fresh=prior in {'review','verify','seo'} and stage in {'verify','seo','release'})
                    if prior in {'review','verify','seo'}:
                        for output,sha in entry.get('outputs',{}).items():
                            if not inside(root,output).is_file() or digest(inside(root,output).read_bytes())!=sha: raise HarnessError('prerequisite output changed: '+output)
            if any(state['stages'][s]['status']!='passed' for s in earlier): raise HarnessError('earlier stages have not passed')
            if stage=='seo': require_seo_gate(root)
            errors=validate(root)
            if errors: raise HarnessError('; '.join(errors))
            if stage in {'scope','marketplace','scaffold','design','admin-model','plan','test','implement','review','verify','release'} and not read_json(Path(root)/'context/requirements.json'): raise HarnessError('requirements cannot be empty')
            if stage in {'plan','test','implement','review','verify','release'} and not read_json(Path(root)/'context/tasks.json'): raise HarnessError('tasks cannot be empty')
            if stage=='admin-model':
                errors=validate_editability_plan(root)
                if errors: raise HarnessError('; '.join(errors))
            if stage in {'verify','release'} and audit_editability(root)['outcome']!='passed':
                raise HarnessError('editability verification has not passed')
            if stage in {'verify','release'}:
                for phases in state.get('slices',{}).values():
                    for item in phases:
                        if not inside(root,item['evidence']).is_file() or digest(inside(root,item['evidence']).read_bytes())!=item['sha256']: raise HarnessError('slice history evidence changed')
                        validate_evidence(root,item['evidence'],item['phase'],fresh=False)
                requirements=read_json(Path(root)/'context/requirements.json');tasks=read_json(Path(root)/'context/tasks.json')
                for req in requirements:
                    if req.get('status') in {'blocked','failed'}: raise HarnessError('selected requirement is '+req['status']+': '+req['id'])
                    if req.get('status')=='excluded' and not req.get('rationale'): raise HarnessError('excluded requirement needs rationale: '+req['id'])
                for candidate in tasks:
                    if candidate.get('status') not in {'passed','excluded'}: raise HarnessError('selected task has not passed: '+candidate['id'])
                for task in tasks:
                    if task.get('status')=='excluded':
                        if not task.get('rationale'): raise HarnessError('excluded task needs rationale: '+task['id'])
                        continue
                    if task.get('status')!='passed': raise HarnessError('selected task has not passed: '+task['id'])
                    paths=task.get('evidence',[])
                    if isinstance(paths,str): paths=[paths]
                    if not isinstance(paths,list) or not paths: raise HarnessError('task evidence missing: '+task['id'])
                    for path in paths: validate_evidence(root,path,fresh=False,task=task)
                    acceptance=task.get('acceptance_evidence')
                    if not acceptance: raise HarnessError('task current acceptance evidence missing: '+task['id'])
                    record=validate_evidence(root,acceptance,'verify',task=task,required_checks=task.get('acceptance_checks',[]))
                    if not set(task.get('surfaces',[]))<=set(record.get('surfaces',[])): raise HarnessError('task acceptance omits selected surfaces')
                    phases=state.get('slices',{}).get(task['id'],[])
                    if not phases or phases[-1]['phase']!='review': raise HarnessError('task lacks completed test/implement/review slice history: '+task['id'])
                selected={r['id'] for r in requirements if r.get('status')!='excluded'}
                covered={r for task in tasks if task.get('status')=='passed' for r in task.get('requirement_ids',[])}
                if not selected<=covered: raise HarnessError('selected requirements lack completed tasks')
                for req in requirements:
                    if req.get('status')=='excluded': continue
                    task_surfaces={surface for task in tasks if task.get('status')=='passed' and req['id'] in task.get('requirement_ids',[]) for surface in task.get('surfaces',[])}
                    if not set(req.get('surfaces',[]))<=task_surfaces: raise HarnessError('requirement lacks verified task surface coverage: '+req['id'])
        if status=='passed':
            validate_stage_outputs(root,stage)
            if STAGES.index(stage)>STAGES.index('design'):
                validate_stage_outputs(root,'design',approval=False)
                if STAGES.index(stage)>=STAGES.index('implement'): validate_design_contract(root,implemented=True)
                validate_stage_assets(root,stage)
            if stage in {'verify','release'}:
                validate_catalog_gate(root, launch=True)
                validate_build_readiness(root,launch=True)
        state['stages'][stage]={'status':status,'evidence':evidence,'evidence_sha256':digest(inside(root,evidence).read_bytes()) if evidence else None,'updated_at':now(),'outputs':{'context/'+path:digest(inside(root,'context/'+path).read_bytes()) for path in design_outputs(root,stage) if inside(root,'context/'+path).is_file()}}
        state.setdefault('history',[]).append({'stage':stage,**state['stages'][stage]})
        if status!='passed':
            for later in STAGES[STAGES.index(stage)+1:]:
                if state['stages'][later]['status']=='passed': state['stages'][later]['status']='stale'
        state['source_fingerprint']=fingerprint(root)
        state['input_fingerprint']=input_fingerprint(root)
        state['input_domains']=input_domains(root)
        save_state(root,state,'checkpoint',{'stage':stage,'status':status})
        return state

def seo_module():
    spec=importlib.util.spec_from_file_location('harness_seo',Path(__file__).with_name('seo.py'))
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def seo_waiver_subject(root):
    """The SEO waiver covers the current source only: any later source change needs a new waiver."""
    return digest(('seo-waiver\n'+fingerprint(root)).encode())

def require_seo_gate(root,thresholds=None):
    result=seo_module().validate(root,thresholds)
    if result['outcome']=='passed': return result
    if inside(root,SEO_WAIVER).is_file():
        try: quality_module().approval(root,SEO_WAIVER,[seo_waiver_subject(root)]);return {**result,'outcome':'waived','waiver':SEO_WAIVER}
        except ValueError as exc: raise HarnessError('SEO gate failed ('+'; '.join(result['failures'])+') and the SEO waiver is invalid: '+str(exc)) from exc
    raise HarnessError('SEO gate failed: '+'; '.join(result['failures'])+'. Run the seo-audit/seo-fix skills, or the owner waives it by setting "seo_waiver": true in approvals.json')

def resume(root):
    with state_lock(root):
        project_path=Path(root)/'context/project.json';project=read_json(project_path)
        if not project.get('project_id'):
            project['project_id']=str(uuid.uuid4());atomic_json(project_path,project)
        state=read_state(root)
        if state.get('project_id')!=project['project_id']: save_state(root,state,'identity_upgraded',{'project_id':project['project_id']})
        legacy=[name for name,entry in state['stages'].items() if entry['status']=='passed' and not entry.get('evidence_sha256')]
        for name in legacy: state['stages'][name]['status']='stale'
        if legacy: save_state(root,state,'legacy_evidence_migration',{'stale':legacy,'action':'Revalidate old approvals; historical files retained.'})
        reconcile_checkpoint_inputs(root,state)
        damaged=[]
        for name,entry in state['stages'].items():
            if entry['status']!='passed' or not entry.get('evidence'): continue
            try:
                if digest(inside(root,entry['evidence']).read_bytes())!=entry.get('evidence_sha256'): raise HarnessError('record changed')
                validate_evidence(root,entry['evidence'],name,fresh=name in {'review','verify','seo','release'})
                if name in {'review','verify','seo'}:
                    for output,sha in entry.get('outputs',{}).items():
                        if digest(inside(root,output).read_bytes())!=sha: raise HarnessError('review/acceptance output changed')
            except (HarnessError,OSError): damaged.append(name)
        if damaged:
            earliest=min(STAGES.index(name) for name in damaged)
            for name in STAGES[earliest:]:
                if state['stages'][name]['status']=='passed': state['stages'][name]['status']='stale'
            save_state(root,state,'evidence_drift',{'damaged_stages':damaged})
        atomic_json(Path(root)/'context/state/run.json',state)
        write_packet(root,state)
        return state

def record_evidence(root,stage,artifact,check_id,task_ids=None,requirement_ids=None):
    stage=normalize_stage(stage);project=read_json(Path(root)/'context/project.json')
    if not project.get('project_id'): raise HarnessError('run resume to upgrade legacy project identity before collecting evidence')
    artifact_path=inside(root,artifact)
    if not artifact_path.is_file() or not artifact_path.is_relative_to((Path(root)/'context/evidence').resolve()): raise HarnessError('artifact must exist under context/evidence')
    return {'schema_version':2,'project_id':project['project_id'],'client_id':project['client_id'],'environment_id':project.get('environment_id',project['client_id']+'-local'),'stage':stage,'outcome':'passed','source_fingerprint':fingerprint(root),'input_fingerprint':input_fingerprint(root),'recorded_at':now(),'environment':project.get('environment_id',project['client_id']+'-local'),'task_ids':task_ids or [],'requirement_ids':requirement_ids or [],'checks':[{'id':check_id,'name':check_id,'outcome':'passed','artifact':artifact,'sha256':digest(artifact_path.read_bytes())}]}

def slice_checkpoint(root,task_id,phase,evidence):
    if phase not in {'test','implement','review'}: raise HarnessError('invalid slice phase')
    with state_lock(root):
        state=read_state(root);reconcile_checkpoint_inputs(root,state)
        tasks=read_json(Path(root)/'context/tasks.json');task=next((t for t in tasks if t['id']==task_id),None)
        if not task: raise HarnessError('unknown slice task')
        record=validate_evidence(root,evidence,phase)
        if task_id not in record.get('task_ids',[]) or not set(task['requirement_ids'])<=set(record.get('requirement_ids',[])): raise HarnessError('slice evidence subject mismatch')
        phases=state.setdefault('slices',{}).setdefault(task_id,[])
        if phase!='test' and (not phases or phases[-1]['phase']!={'implement':'test','review':'implement'}[phase]): raise HarnessError('slice requires test → implement → review order')
        if any(next(t for t in tasks if t['id']==dep).get('status')!='passed' for dep in task.get('depends_on',[])): raise HarnessError('slice dependencies not passed')
        phases.append({'phase':phase,'evidence':evidence,'sha256':digest(inside(root,evidence).read_bytes()),'at':now()})
        save_state(root,state,'slice_checkpoint',{'task_id':task_id,'phase':phase});write_packet(root,state)
        return phases

def acquire_worker(root,ident,task,slots,complexity):
    if not ident or not task: raise HarnessError('worker and task IDs required')
    if slots<1: raise HarnessError('slots includes coordinator and must be positive')
    with state_lock(root):
        state=read_state(root);project=read_json(Path(root)/'context/project.json')
        tasks=read_json(Path(root)/'context/tasks.json')
        selected=next((item for item in tasks if item.get('id')==task),None)
        if not selected or not selected.get('owned_paths') or selected.get('status') not in {'pending','in_progress'}: raise HarnessError('lease requires a ready declared task with owned_paths')
        if any(next((item.get('status') for item in tasks if item.get('id')==dep),None)!='passed' for dep in selected.get('depends_on',[])): raise HarnessError('worker task dependency not passed')
        owned=[inside(root,path) for path in selected['owned_paths']]
        for worker in state['workers'].values():
            for path in worker.get('owned_paths',[]):
                active=inside(root,path)
                if any(candidate.is_relative_to(active) or active.is_relative_to(candidate) for candidate in owned): raise HarnessError('worker path ownership overlaps an active lease')
        policy=project.get('parallelism',{})
        limit=min(10,int(policy.get('absolute_max_workers',10)),slots-1,{'low':1,'medium':min(5,int(policy.get('default_max_workers',5))),'high':10}[complexity])
        if any(w['task']==task for w in state['workers'].values()): raise HarnessError('task already leased')
        configured=state.get('runtime_slots')
        if state['workers'] and configured!=slots: raise HarnessError('runtime slots cannot change during active leases')
        state['runtime_slots']=slots
        if ident in state['workers']: raise HarnessError('worker already leased')
        if len(state['workers'])>=limit: raise HarnessError('global worker/runtime cap reached')
        state['workers'][ident]={'task':task,'acquired_at':now(),'lease_id':str(uuid.uuid4()),'heartbeat_at':now(),'owned_paths':selected['owned_paths']}
        save_state(root,state,'worker_acquired',{'id':ident,'limit':limit})
        return state['workers']

def release_worker(root,ident):
    with state_lock(root):
        state=read_state(root)
        if ident not in state['workers']: raise HarnessError('unknown worker lease')
        del state['workers'][ident];save_state(root,state,'worker_released',{'id':ident})
        return state['workers']

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[2])
    sub=parser.add_subparsers(dest='command',required=True)
    p=sub.add_parser('init');p.add_argument('--client',required=True);p.add_argument('--platform',choices=['shopify','wordpress'])
    for command in ['scan','status','resume','validate','fingerprint','validate-editability-plan','validate-design','validate-research']: sub.add_parser(command)
    sub.add_parser('validate-seo',help='Check the latest context/seo scorecard against context/seo/thresholds.json (seo.py)').add_argument('--thresholds',type=Path)
    readiness=sub.add_parser('validate-readiness')
    readiness.add_argument('--launch',action='store_true',help='Reject prototype targets and unresolved launch inputs')
    assets=sub.add_parser('validate-assets')
    assets.add_argument('--require',action='store_true',help='Fail when context/media/asset-manifest.json is missing')
    quality=sub.add_parser('validate-quality')
    quality.add_argument('--phase',choices=['catalog','design','implementation','review'],default='implementation')
    quality.add_argument('--approved',action='store_true',help='Require actual human design approval; passed design checkpoints always require it')
    p=sub.add_parser('stamp-design',help='Compute design-record hashes, theme signature diff and preview file list; prints the approval template')
    p.add_argument('--migrate',action='store_true',help='Merge legacy client-design/quality-plan/build-readiness into design-record.json first')
    p.add_argument('--refresh-readiness',action='store_true',help='Rewrite stale source hashes in the readiness section (reported as notes otherwise)')
    p.add_argument('--dry-run',action='store_true')
    sub.add_parser('validate-concept')
    p=sub.add_parser('exemplars',help='List the agency quality-bar exemplar images to open before concept/design (exemplars.py)');p.add_argument('--dir',type=Path);p.add_argument('--check',action='store_true')
    p=sub.add_parser('theme-baseline',help='Boilerplate maintainers: record/check the theme baseline manifest');p.add_argument('--write',action='store_true');p.add_argument('--check',action='store_true')
    p=sub.add_parser('approvals',help='Show every approval gate in approvals.json (the owner flips false to true); --sync records/resets them')
    p.add_argument('--sync',action='store_true',help='Record gates the owner set to true, reset gates whose work changed (run by ./agency)')
    p.add_argument('--reviewer',default='owner',help='Name stored on new approval records')
    p=sub.add_parser('waiver-subjects',help='Print the subject hash and approvals.json gate for each research waiver');p.add_argument('--site')
    p=sub.add_parser('runner-key',help='Create the capture/judge runner signing key outside the repository');p.add_argument('--init',action='store_true',required=True)
    content=sub.add_parser('inventory-content')
    content.add_argument('--refresh',action='store_true',help='Accepted for compatibility; an existing ledger is always refreshed (unchanged dispositions kept, prior ledger archived, changed inputs reset to pending)')
    p=sub.add_parser('audit-editability');p.add_argument('--strict',action='store_true')
    p=sub.add_parser('checkpoint');p.add_argument('--stage',required=True);p.add_argument('--status',required=True,choices=sorted(STATUSES));p.add_argument('--evidence')
    p=sub.add_parser('record-evidence');p.add_argument('--stage',required=True);p.add_argument('--artifact',required=True);p.add_argument('--check',required=True);p.add_argument('--task',action='append',default=[]);p.add_argument('--requirement',action='append',default=[]);p.add_argument('--out',required=True);p.add_argument('--test-mode',choices=['expected_red','regression']);p.add_argument('--command',dest='test_command');p.add_argument('--exit-code',type=int);p.add_argument('--expected-failure')
    p=sub.add_parser('slice');p.add_argument('--task',required=True);p.add_argument('--phase',choices=['test','implement','review'],required=True);p.add_argument('--evidence',required=True)
    p=sub.add_parser('workers'); w=p.add_subparsers(dest='operation',required=True)
    q=w.add_parser('acquire');q.add_argument('--id',required=True);q.add_argument('--task',required=True);q.add_argument('--slots',type=int,required=True,help='Total runtime agent slots INCLUDING coordinator');q.add_argument('--complexity',choices=['low','medium','high'],default='medium')
    q=w.add_parser('release');q.add_argument('--id',required=True)
    args=parser.parse_args(argv);root=args.root.resolve()
    try:
        if args.command=='init': result=initialize(root,args.client,args.platform)
        elif args.command=='fingerprint': result={'source_fingerprint':fingerprint(root),'input_fingerprint':input_fingerprint(root)}
        elif args.command=='status': result=read_state(root)
        elif args.command=='resume': result=resume(root)
        elif args.command=='scan':
            path=Path(__file__).with_name('inventory.py');spec=importlib.util.spec_from_file_location('harness_inventory',path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
            with state_lock(root): result=module.scan(root)
        elif args.command=='validate-quality':result=validate_quality(root,args.phase,approved=args.approved)
        elif args.command=='approvals': result=approvals(root,sync=args.sync,reviewer=args.reviewer)
        elif args.command=='waiver-subjects': result={'waivers':waiver_subjects(root,args.site),'note':'The owner approves each site by setting research_waivers.<site_id> to true in approvals.json; the agent must stop and ask them.'}
        elif args.command=='runner-key': result=init_runner_key(root)
        elif args.command=='inventory-content':
            with state_lock(root):
                q=quality_module();dest=inside(root,q.COVERAGE)
                # An existing ledger is always refreshed: unchanged dispositions are kept, the prior ledger is
                # archived to coverage-history/ and changed inputs return to pending. --refresh is accepted as a no-op.
                result=q.refresh_inventory(root)
                prior=read_json(dest) if dest.exists() else None
                # Archive only a ledger that actually changes, so repeated runs do not pile up identical copies.
                if prior is not None and prior!=result:atomic_json(root/('context/catalog/coverage-history/'+str(uuid.uuid4())+'.json'),prior)
                atomic_json(dest,result)
            result={'outcome':'inventoried','path':q.COVERAGE,'products':len(result['products']),'next':'Resolve every pending field/media with its runtime/review destination or a specific withholding/exclusion reason. No input or runtime source was changed.'}
        elif args.command=='validate-readiness': result=validate_build_readiness(root,launch=args.launch)
        elif args.command=='validate-assets': result=validate_assets(root,require=args.require)
        elif args.command=='stamp-design':
            with state_lock(root): result=design_record_module().stamp(root,migrate_legacy=args.migrate,dry_run=args.dry_run,refresh_readiness=args.refresh_readiness)
        elif args.command=='exemplars':
            spec=importlib.util.spec_from_file_location('harness_exemplars',Path(__file__).with_name('exemplars.py'))
            module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
            result=module.exemplar_files(root,args.dir,check=args.check)
            if args.check and (result['missing'] or result['changed']): print(json.dumps(result,indent=2));return 1
        elif args.command=='validate-concept':
            # Concept directions are derived from the research teardowns, so they must exist first.
            validate_reference_observations(root)
            try: concept=design_record_module().validate_concept(root,schema_errors,quality_module().approval)
            except ValueError as exc: raise HarnessError(str(exc)) from exc
            result={'outcome':'passed','selected':concept['selection']['direction_id']}
        elif args.command=='theme-baseline':
            module=design_record_module();name=module.platform(root);target=root/module.BASELINE;manifest=module.baseline_manifest(root,name)
            if args.write: pin=module.write_baseline(root,manifest);result={'outcome':'written','path':module.BASELINE,'files':len(manifest['files']),'theme_baseline_sha256':pin}
            else:
                current=module.read(target) if target.is_file() else None
                try: module.baseline(root,name);pinned=True
                except ValueError: pinned=False
                result={'outcome':'passed' if current==manifest and pinned else 'failed','path':module.BASELINE,'pinned':pinned,'drift':module.theme_diff(root,name)['changed'] if current and pinned else 'missing' if not current else 'unpinned: version.json theme_baseline_sha256 does not match; rerun theme-baseline --write'}
                if args.check and result['outcome']!='passed': print(json.dumps(result,indent=2),file=sys.stderr);return 1
        elif args.command=='validate-research': result=validate_research(root)
        elif args.command=='validate-seo':
            result=seo_module().validate(root,args.thresholds);print(json.dumps(result,indent=2));return int(result['outcome']!='passed')
        elif args.command=='validate-design':
            validate_stage_outputs(root,'design');result={'outcome':'passed'}
        elif args.command in {'validate','validate-editability-plan'}:
            errors=validate(root) if args.command=='validate' else validate_editability_plan(root);result={'outcome':'failed' if errors else 'passed','errors':errors};print(json.dumps(result,indent=2));return int(bool(errors))
        elif args.command=='record-evidence':
            target=inside(root,args.out)
            if not target.is_relative_to((root/'context/evidence').resolve()) or target.exists(): raise HarnessError('new evidence path required under context/evidence; history is immutable')
            result=record_evidence(root,args.stage,args.artifact,args.check,args.task,args.requirement)
            if args.stage in {'test','ecom-test'}:
                if not args.test_mode or not args.test_command or args.exit_code is None: raise HarnessError('test proof requires --test-mode --command --exit-code')
                if args.test_mode=='expected_red' and not args.expected_failure: raise HarnessError('expected red proof requires --expected-failure')
                result['test_result']={'mode':args.test_mode,'command':args.test_command,'exit_code':args.exit_code}
                if args.expected_failure: result['test_result']['expected_failure']=args.expected_failure
            atomic_json(target,result)
        elif args.command=='slice': result=slice_checkpoint(root,args.task,args.phase,args.evidence)
        elif args.command=='checkpoint': result=checkpoint(root,args.stage,args.status,args.evidence)
        elif args.command=='audit-editability':
            result=audit_editability(root);atomic_json(root/'context/evidence/editability-report.json',result);print(json.dumps(result,indent=2));return int(args.strict and result['outcome']!='passed')
        elif args.command=='workers' and args.operation=='acquire': result=acquire_worker(root,args.id,args.task,args.slots,args.complexity)
        elif args.command=='workers' and args.operation=='release': result=release_worker(root,args.id)
        else: raise HarnessError('Unknown harness command')
        print(json.dumps(result,indent=2));return 0
    except (HarnessError,OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        print(json.dumps({'outcome':'failed','error':str(exc)}),file=sys.stderr);return 1

if __name__=='__main__': raise SystemExit(main())
