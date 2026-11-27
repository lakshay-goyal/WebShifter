"""Synthetic validator fixtures only. Never client approval, browser proof or production acceptance.

Valid fixtures are built the way the real runners build them: decodable PNG pixels, records signed
with a runner key supplied by the test and an SSH-signed approval written by `cli.py approve`. The
throwaway SSH key and allow-list live in a temp dir and reach quality.py only through the in-process
TEST_HOOKS attribute (never an environment variable). Without ssh-keygen these tests are skipped.
"""
import atexit
import importlib.util
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib

TEST_RUNNER_KEY = 'synthetic-test-runner-key-not-a-real-secret-0000'
TEST_PRINCIPAL = 'synthetic-approver@example.invalid'
_KEYS = {}


def shared_quality():
    """The process-wide quality module cli.py and crawl_manifest.py also use."""
    path = (Path(__file__).resolve().parents[1] / 'quality.py')
    module = sys.modules.get('harness_quality')
    if module is None or not getattr(module, '__file__', None) or Path(module.__file__).resolve() != path:
        spec = importlib.util.spec_from_file_location('harness_quality', path)
        module = importlib.util.module_from_spec(spec); sys.modules['harness_quality'] = module; spec.loader.exec_module(module)
    return module


def ssh_test_key(name='approver', principal=TEST_PRINCIPAL):
    """Generate (once per process) a throwaway ed25519 key and an allow-list naming it."""
    if name not in _KEYS:
        if shutil.which('ssh-keygen') is None: raise unittest.SkipTest('ssh-keygen unavailable; SSH approval signatures cannot be tested')
        folder = Path(tempfile.mkdtemp(prefix='agency-test-ssh-')); atexit.register(shutil.rmtree, folder, True)
        key = folder / name
        subprocess.run(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-C', principal, '-f', str(key)], check=True)
        public = ' '.join(Path(str(key) + '.pub').read_text().split()[:2])
        signers = folder / 'allowed_signers'
        signers.write_text('# synthetic test allow-list, not a real approver\n' + principal + ' ' + public + '\n')
        _KEYS[name] = {'key': str(key), 'public': public, 'allowed_signers': str(signers), 'principal': principal}
    return _KEYS[name]


def use_test_keys():
    q = shared_quality(); signer = ssh_test_key()
    q.TEST_HOOKS['runner_key'] = TEST_RUNNER_KEY
    q.TEST_HOOKS['allowed_signers'] = signer['allowed_signers']
    return signer


def pin_version(root, **pins):
    """Merge maintainer pins (theme/starter baseline hashes) into the temp repo's harness version.json."""
    path = Path(root) / '.agents/harness/version.json'
    data = json.loads(path.read_text()) if path.is_file() else {}
    data.update(pins); path.parent.mkdir(parents=True, exist_ok=True); path.write_text(json.dumps(data, indent=2) + '\n')


def ensure_project(root, client_id='pilot'):
    """Approvals bind a client identity; research-only temp repos may not have run `init`."""
    path = Path(root) / 'context/project.json'
    if not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True); path.write_text(json.dumps({'schema_version': 1, 'client_id': client_id, 'platform': 'shopify'}))


def approve_waiver(h, root, site_id):
    """Synthetic stand-in for the owner running `cli.py approve --waiver <site_id> --key`."""
    ensure_project(root); signer = use_test_keys()
    return h.approve_waivers(root, signer['principal'], site_id, signer['key'])


def approve(h, root, subjects, out, extra=None):
    """Synthetic stand-in for the owner running `cli.py approve --key`; NOT an actual human approval."""
    signer = use_test_keys()
    return h.record_approval(root, signer['principal'], subjects, out, extra, key=signer['key'])


def png_bytes(width, height, rows, channels=3, filters=None):
    """Minimal stdlib PNG encoder. `rows(y)` returns raw scanline bytes; `filters(y)` picks 0..4."""
    ctype = {1: 0, 2: 4, 3: 2, 4: 6}[channels]; bpp = channels; prev = bytes(width*channels); out = bytearray()
    for y in range(height):
        line = rows(y); f = filters(y) if filters else 0
        if f == 0: enc = line
        else:
            enc = bytearray(len(line))
            for i, v in enumerate(line):
                a = line[i-bpp] if i >= bpp else 0; b = prev[i]; c = prev[i-bpp] if i >= bpp else 0
                if f == 1: pred = a
                elif f == 2: pred = b
                elif f == 3: pred = (a+b) >> 1
                else:
                    p = a+b-c; pa, pb, pc = abs(p-a), abs(p-b), abs(p-c)
                    pred = a if pa <= pb and pa <= pc else b if pb <= pc else c
                enc[i] = (v-pred) & 255
        out += bytes([f]) + bytes(enc); prev = line
    def chunk(kind, body): return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind+body) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, ctype, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(out), 6)) + chunk(b'IEND', b'')


def page_png(width, height, seed=0):
    """A busy synthetic 'page': banded gradients with many colours, so it is neither blank nor tiny."""
    bands = [bytes(v for x in range(width) for v in ((x*255//width+k*37+seed) % 256, (k*53+seed) % 256, (255-x*255//width) % 256)) for k in range(16)]
    return png_bytes(width, height, lambda y: bands[(y//24) % 16])

from tests.research_fixture import seed_research


def seed_quality(root,h,complete=True):
    seed_research(root)
    use_test_keys()
    q=h.quality_module();client=h.read_json(root/'context/project.json')['client_id']
    def put(path,value):h.atomic_json(root/path,value);return {'path':path,'sha256':h.digest((root/path).read_bytes())}
    def ref(path):return {'path':path,'sha256':h.digest((root/path).read_bytes())}
    req=h.read_json(root/'context/requirements.json')
    if not req: req=[{'id':'R1','source':'synthetic','acceptance_criteria':['Content task']}];put('context/requirements.json',req)
    req_id=req[0]['id']
    source=root/'apps/quality-view.tsx';source.parent.mkdir(parents=True,exist_ok=True);source.write_text('export function View({title}: {title?: string}) { return title; }')
    # Stand-in for the baseline captured from the unmodified boilerplate (packages/verify/baselines/).
    starter=put('packages/verify/baselines/synthetic/baseline.json',{'schema_version':1,'platform':'synthetic','pages':[]})
    pin_version(root,starter_baseline_sha256=starter['sha256'])
    contract=put('context/design/quality-parameters.json',{'type':'object','additionalProperties':False,'properties':{'title':{'type':'string'}}})
    log=root/'context/evidence/quality/parameters.log';log.parent.mkdir(parents=True,exist_ok=True);log.write_text('Synthetic compiler/native-contract result; not actual browser or production proof')
    proof=put('context/evidence/quality/parameter-check.json',{'recorded_at':h.now(),'kind':'typecheck','command':'synthetic fixture, no real compiler/browser claim','exit_code':0,'source_sha256':h.digest(source.read_bytes()),'parameter_contract_sha256':contract['sha256'],'log':ref('context/evidence/quality/parameters.log')})
    business=root/'context/intake/quality-business.md';business.write_text('Synthetic content-only brand, language and audience facts')
    # Keep intake coverage honest if the surrounding protocol checks it.
    cover=root/'context/intake-coverage.json'
    if cover.exists():
        d=h.read_json(cover);d.setdefault('sources',[]).append({**ref('context/intake/quality-business.md'),'sections':['synthetic'],'status':'read'});put('context/intake-coverage.json',d)
    put('context/design/page-map.json',{'pages':[{'path':'/sample','requirement_ids':[req_id]}]})
    colors={'canvas':'#ffffff','surface':'#ffffff','ink':'#17231d','muted':'#46554c','action':'#126747','action_hover':'#0b5239','focus':'#295c85','danger':'#b42318','disabled':'#657168'}
    fonts={role:{'family':'system-ui','fallback':'sans-serif','license_or_system_basis':'Synthetic OS-system fallback fixture','weight':400,'line_height':1.5,'mobile':16,'desktop':16} for role in ['display','body','label','code']}
    views=[{'width':390,'height':844},{'width':1440,'height':900}]
    previews=[]
    for v in views:
        p=root/f"context/evidence/quality/design-{v['width']}.png";p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(page_png(v['width'],v['height'],seed=1))
        previews.append({'width':v['width'],'screenshot':ref(p.relative_to(root).as_posix())})
    applicable={'brand','content','responsive','behavior','editability','art_direction','distinctiveness'}
    plan={'schema_version':1,'client_id':client,'preflight':{'industry':'Content services','positioning':'Useful explanatory content','locale':'en-IN','audience_jobs':['Understand the service before contact'],'primary_direction':'Information-led and readable','font_rationale':'System typography for a content-first fixture','color_rationale':'Contrast with a restrained action role','sources':[ref('context/intake/quality-business.md')],'colors':colors,'typography':fonts,'spacing':[8,16,24,40],'control_height':44,'control_tolerance':2,'normal_text_contrast':4.5,'large_text_contrast':3},'viewports':views,'previews':previews,'reference_principles':[],'categories':{k:{'applicable':k in applicable,'reason':'Synthetic content-only scope; no product, home, listing or external reference'} for k in q.WEIGHTS},'components':[{'id':'content','source':'apps/quality-view.tsx','parameter_contract':contract,'parameters':{'title':'Synthetic title'},'contract_check':proof}], 'pages':[{'path':'/sample','kind':'custom','goal':'Read a useful introduction and choose a next action','requirement_ids':[req_id],'states':['default','focus'],'control_groups':['actions'],'sections':[{'id':role,'role':role,'component_id':'content','purpose':'Synthetic '+role,'content_requirements':['Source-backed service explanation or genuine next action']} for role in ['introduction','next_action']],'assertions':[{'id':'sample-heading','kind':'heading','expected':'Synthetic title'}]}]}
    put(q.COVERAGE,q.catalog_inventory(root));put(q.PLAN,plan)
    # SSH-signed approval through the CLI, as the owner would record it (synthetic key, not a real approval).
    approve(h,root,[q.plan_hash(root)],'context/evidence/quality/design-approval.json')
    if complete:refresh_quality_evidence(root,h)
    return plan


def judge_runs(q,scores=None,signs=()):
    base={'distinctiveness':3.5,'industry_fit':3.5,'reference_translation':3,'typography':3.5,'imagery':3,'rhythm':3.5,**(scores or {})}
    return [{'scores':dict(base),'template_signs':{s:(s in signs) for s in q.TEMPLATE_SIGNS},'rationale':'Synthetic judge run '+str(i)} for i in range(3)]


def write_judge(root,h,runs):
    q=h.quality_module();key=q.runner_key(root);client=h.read_json(root/'context/project.json')['client_id']
    sheet=root/'context/evidence/quality/contact-sheets/sample.html';sheet.parent.mkdir(parents=True,exist_ok=True);sheet.write_text('<!doctype html><title>Synthetic contact sheet</title>')
    med={k:q.median([r['scores'][k] for r in runs]) for k in q.JUDGE_CATEGORIES}
    signs=sorted(s for s in q.TEMPLATE_SIGNS if sum(r['template_signs'][s] for r in runs)*2>len(runs))
    record={'schema_version':1,'client_id':client,'recorded_at':h.now(),'model':'synthetic-test-judge','builder_context':False,'observations_sha256':h.digest((root/q.OBSERVATIONS).read_bytes()),'source_fingerprint':h.fingerprint(root),'input_fingerprint':h.input_fingerprint(root),'contact_sheets':[{'path':sheet.relative_to(root).as_posix(),'sha256':h.digest(sheet.read_bytes())}],'runs':runs,'median':med,'template_signs_present':signs}
    h.atomic_json(root/q.JUDGE,q.sign_record(record,key,'visual-judge'))


def write_similarity(root,h,visual=0.41,structure=0.5):
    q=h.quality_module();key=q.runner_key(root);plan=q.load_plan(root);client=plan['client_id']
    base='packages/verify/baselines/synthetic/baseline.json'
    rows=[{'page':p['path'],'width':v['width'],'baseline_page':'/','visual_similarity':visual,'structure_similarity':structure} for p in plan['pages'] for v in plan['viewports']]
    limits={'visual_max':0.88,'structure_max':0.9}
    outcome='passed' if all(r['visual_similarity']<limits['visual_max'] and r['structure_similarity']<limits['structure_max'] for r in rows) else 'failed'
    record={'schema_version':1,'client_id':client,'recorded_at':h.now(),'observations_sha256':h.digest((root/q.OBSERVATIONS).read_bytes()),'source_fingerprint':h.fingerprint(root),'input_fingerprint':h.input_fingerprint(root),'baseline':{'path':base,'sha256':h.digest((root/base).read_bytes())},'thresholds':limits,'comparisons':rows,'outcome':outcome}
    h.atomic_json(root/q.SIMILARITY,q.sign_record(record,key,'starter-similarity'))


def refresh_quality_evidence(root,h):
    use_test_keys()
    q=h.quality_module();plan=q.load_plan(root);client=plan['client_id'];source=h.fingerprint(root);inputs=h.input_fingerprint(root)
    def put(path,v):h.atomic_json(root/path,v);return {'path':path,'sha256':h.digest((root/path).read_bytes())}
    entries=[]
    captures={}
    for v in plan['viewports']:
        p=root/f"context/evidence/quality/capture-{v['width']}.png";p.write_bytes(page_png(v['width'],v['height'],seed=2))
        captures[v['width']]={'path':p.relative_to(root).as_posix(),'sha256':h.digest(p.read_bytes())}
    for page in plan['pages']:
        for v in plan['viewports']:
            for state in page['states']:
                name=f"sample-{v['width']}-{state}"
                dom=put('context/evidence/quality/'+name+'.json',{'source_fingerprint':source,'url':'https://example.invalid/sample','viewport':v,'document_width':v['width'],'text':'Synthetic title service information contact','headings':[{'text':'Synthetic title','level':1}],'media_roles':[],'media_source_hashes':[],'regions':{},'control_groups':{'actions':[48,48]},'color_pairs':[{'kind':'normal','foreground':'#17231d','background':'#ffffff'}],'fonts':{role:'system-ui, sans-serif' for role in ['display','body','label']},'broken_images':[],'overflowing_images':[]})
                interaction=put('context/evidence/quality/'+name+'-interaction.json',{'recorded_at':h.now(),'state':state,'action':'Synthetic fixture action','observed':'Synthetic fixture observation; no browser claim','outcome':'passed'})
                entries.append({'page':page['path'],'width':v['width'],'state':state,'dom':dom,'screenshot':captures[v['width']],'interaction':interaction})
    record={'schema_version':1,'client_id':client,'recorded_at':h.now(),'runner':'synthetic-test-signer','plan_sha256':q.plan_hash(root),'source_fingerprint':source,'input_fingerprint':inputs,'entries':entries}
    obs=put(q.OBSERVATIONS,q.sign_record(record,q.runner_key(root),'capture'))
    write_judge(root,h,judge_runs(q));write_similarity(root,h)
    reviewed={k for k,v in plan['categories'].items() if v['applicable']}-q.JUDGE_OWNED
    put(q.REVIEW,{'schema_version':1,'client_id':client,'recorded_at':h.now(),'plan_sha256':q.plan_hash(root),'observations_sha256':obs['sha256'],'source_fingerprint':source,'input_fingerprint':inputs,'independent':True,'reviewer':'Synthetic independent protocol reviewer, not a human UI review','outcome':'passed','open_blockers':[],'scores':[{'category':k,'score':3.5,'rationale':'Synthetic fixture assertion','evidence':[obs]} for k in sorted(reviewed)],'checks':{k:{'outcome':'passed','evidence':[obs]} for k in ['reference_match','content_completeness','keyboard_focus_zoom','media_accuracy','adapter_parity','admin_propagation']}})
