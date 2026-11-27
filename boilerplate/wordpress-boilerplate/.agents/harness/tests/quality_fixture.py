"""Synthetic validator fixtures only. Never client approval, browser proof or production acceptance."""
import json
from pathlib import Path

from tests.research_fixture import seed_research


def seed_quality(root,h,complete=True):
    seed_research(root)
    q=h.quality_module();client=h.read_json(root/'context/project.json')['client_id']
    def put(path,value):h.atomic_json(root/path,value);return {'path':path,'sha256':h.digest((root/path).read_bytes())}
    def ref(path):return {'path':path,'sha256':h.digest((root/path).read_bytes())}
    req=h.read_json(root/'context/requirements.json')
    if not req: req=[{'id':'R1','source':'synthetic','acceptance_criteria':['Content task']}];put('context/requirements.json',req)
    req_id=req[0]['id']
    source=root/'apps/quality-view.tsx';source.parent.mkdir(parents=True,exist_ok=True);source.write_text('export function View({title}: {title?: string}) { return title; }')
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
        p.write_bytes(b'\x89PNG\r\n\x1a\n'+b'\x00\x00\x00\rIHDR'+v['width'].to_bytes(4,'big')+v['height'].to_bytes(4,'big')+b'synthetic-not-a-real-image')
        previews.append({'width':v['width'],'screenshot':ref(p.relative_to(root).as_posix())})
    plan={'schema_version':1,'client_id':client,'preflight':{'industry':'Content services','positioning':'Useful explanatory content','locale':'en-IN','audience_jobs':['Understand the service before contact'],'primary_direction':'Information-led and readable','font_rationale':'System typography for a content-first fixture','color_rationale':'Contrast with a restrained action role','sources':[ref('context/intake/quality-business.md')],'colors':colors,'typography':fonts,'spacing':[8,16,24,40],'control_height':44,'control_tolerance':2,'normal_text_contrast':4.5,'large_text_contrast':3},'viewports':views,'previews':previews,'reference_principles':[],'categories':{k:{'applicable':k in {'brand','content','responsive','behavior','editability'},'reason':'Synthetic content-only scope; no product, home, listing or external reference'} for k in q.WEIGHTS},'components':[{'id':'content','source':'apps/quality-view.tsx','parameter_contract':contract,'parameters':{'title':'Synthetic title'},'contract_check':proof}], 'pages':[{'path':'/sample','kind':'custom','goal':'Read a useful introduction and choose a next action','requirement_ids':[req_id],'states':['default','focus'],'control_groups':['actions'],'sections':[{'id':role,'role':role,'component_id':'content','purpose':'Synthetic '+role,'content_requirements':['Source-backed service explanation or genuine next action']} for role in ['introduction','next_action']],'assertions':[{'id':'sample-heading','kind':'heading','expected':'Synthetic title'}]}]}
    put(q.COVERAGE,q.catalog_inventory(root));put(q.PLAN,plan)
    put('context/evidence/quality/design-approval.json',{'schema_version':1,'client_id':client,'recorded_at':h.now(),'actor_kind':'human','reviewer':'Synthetic protocol actor; NOT an actual human approval','status':'approved','subject_hashes':[h.digest((root/q.PLAN).read_bytes())]})
    if complete:refresh_quality_evidence(root,h)
    return plan


def refresh_quality_evidence(root,h):
    q=h.quality_module();plan=q.read(root/q.PLAN);client=plan['client_id'];source=h.fingerprint(root);inputs=h.input_fingerprint(root)
    def put(path,v):h.atomic_json(root/path,v);return {'path':path,'sha256':h.digest((root/path).read_bytes())}
    entries=[]
    for page in plan['pages']:
        for v in plan['viewports']:
            for state in page['states']:
                name=f"sample-{v['width']}-{state}"
                dom=put('context/evidence/quality/'+name+'.json',{'source_fingerprint':source,'url':'https://example.invalid/sample','viewport':v,'document_width':v['width'],'text':'Synthetic title service information contact','headings':[{'text':'Synthetic title','level':1}],'media_roles':[],'media_source_hashes':[],'regions':{},'control_groups':{'actions':[48,48]},'color_pairs':[{'kind':'normal','foreground':'#17231d','background':'#ffffff'}],'fonts':{role:'system-ui, sans-serif' for role in ['display','body','label']},'broken_images':[],'overflowing_images':[]})
                interaction=put('context/evidence/quality/'+name+'-interaction.json',{'recorded_at':h.now(),'state':state,'action':'Synthetic fixture action','observed':'Synthetic fixture observation; no browser claim','outcome':'passed'})
                entries.append({'page':page['path'],'width':v['width'],'state':state,'dom':dom,'screenshot':next(x['screenshot'] for x in plan['previews'] if x['width']==v['width']),'interaction':interaction})
    obs=put(q.OBSERVATIONS,{'schema_version':1,'client_id':client,'recorded_at':h.now(),'plan_sha256':h.digest((root/q.PLAN).read_bytes()),'source_fingerprint':source,'input_fingerprint':inputs,'entries':entries})
    put(q.REVIEW,{'schema_version':1,'client_id':client,'recorded_at':h.now(),'plan_sha256':h.digest((root/q.PLAN).read_bytes()),'observations_sha256':obs['sha256'],'source_fingerprint':source,'input_fingerprint':inputs,'independent':True,'reviewer':'Synthetic independent protocol reviewer, not a human UI review','outcome':'passed','open_blockers':[],'scores':[{'category':k,'score':3.5,'rationale':'Synthetic fixture assertion','evidence':[obs]} for k,v in plan['categories'].items() if v['applicable']],'checks':{k:{'outcome':'passed','evidence':[obs]} for k in ['reference_match','content_completeness','keyboard_focus_zoom','media_accuracy','adapter_parity','admin_propagation']}})
