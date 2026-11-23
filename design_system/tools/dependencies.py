"""Selective dependency summaries, graphs, reverse use and source file lists."""
import argparse,json,sys
from pathlib import Path
from vault import Store,selected_ids,json_text

def resolve(ids,store=None):
    s=store or Store();ids=list(dict.fromkeys(ids));resolved=s.closure(ids)
    return {'requested':ids,'resolved':resolved,'edges':{id:s.get(id)['dependencies'] for id in resolved},'contracts':[s.get(id)['doc'] for id in resolved],'files':list(dict.fromkeys(s.get(id)[k] for id in resolved for k in ('doc','html','css','js','metadata') if s.get(id).get(k))),'metadataRead':s.opened}

def reverse(ids,store=None):
    s=store or Store();wanted=set(ids)
    for id in ids:s.get(id)
    result=[];changed=True
    while changed:
        changed=False
        for id in s.byid:
            if id not in wanted and set(s.get(id)['dependencies'])&wanted:wanted.add(id);result.append(id);changed=True
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--id',action='append',default=[]);p.add_argument('--manifest',type=Path);p.add_argument('--mode',choices=['summary','graph','selected-files'],default='summary');p.add_argument('--reverse',action='store_true');a=p.parse_args();ids=a.id+(selected_ids(json.loads(a.manifest.read_text())) if a.manifest else [])
    if not ids:raise ValueError('Provide --id or --manifest')
    data=resolve(ids)
    if a.reverse:print(json_text({'requested':ids,'dependents':reverse(ids)},True),end='')
    elif a.mode=='selected-files':print('\n'.join(data['files']))
    elif a.mode=='graph':print(json_text({'order':data['resolved'],'edges':data['edges']},True),end='')
    else:print(json_text({k:data[k] for k in ('requested','resolved','contracts')},True),end='')
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError,TypeError) as error:sys.exit(str(error))
