#!/usr/bin/env python3
"""Check shared-runtime parity or plan/apply a conflict-safe local tooling upgrade."""
import argparse
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import shutil
import tempfile
import uuid


PLATFORM_KEYS = {'theme_baseline_sha256','starter_baseline_sha256'}


def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def read(path): return json.loads(Path(path).read_text())
# Exemplar images are agency study material copied by create-client.sh, not upgradable tooling.
EXEMPLARS='.agents/harness/exemplars/'
def owned(path): return path.startswith(('.agents/harness/', '.agents/skills/')) and not path.startswith(EXEMPLARS) and '..' not in Path(path).parts


def safe_path(root, relative):
    if Path(relative).is_absolute() or '..' in Path(relative).parts: raise ValueError('Path escapes tooling root')
    path=Path(root)/relative
    for current in [path,*path.parents]:
        if current==root: break
        if current.is_symlink(): raise ValueError('Tooling path cannot traverse symlink: '+str(relative))
    return path


def atomic(path, data):
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,tmp=tempfile.mkstemp(prefix='.'+path.name+'.',dir=path.parent)
    try:
        with os.fdopen(fd,'wb') as stream: stream.write(data);stream.flush();os.fsync(stream.fileno())
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)


def parity(root, peer):
    root=Path(root).resolve();peer=Path(peer).resolve()
    left=read(root/'.agents/harness/version.json');right=read(peer/'.agents/harness/version.json')
    names=sorted(set(left['shared_files'])|set(right['shared_files']))
    different=[]
    for name in names:
        a=safe_path(root,'.agents/harness/'+name);b=safe_path(peer,'.agents/harness/'+name)
        if not a.is_file() or not b.is_file() or sha(a)!=sha(b):different.append(name)
    # Baseline pins are per platform (each boilerplate pins its own theme/starter baseline).
    if {k:v for k,v in left.items() if k not in PLATFORM_KEYS} != {k:v for k,v in right.items() if k not in PLATFORM_KEYS}:different.append('version.json')
    return {'passed':not different,'version':left['version'],'different':different}


def upgrade(source, root, apply=False):
    source=Path(source).resolve();root=Path(root).resolve()
    if source==root:raise ValueError('Upgrade source must be a different repository')
    project=read(safe_path(root,'context/project.json'));platform=project['platform']
    source_platform='wordpress' if (source/'agency.config.json').exists() else 'shopify'
    if platform!=source_platform:raise ValueError('Cannot apply tooling from another platform')
    spec=importlib.util.spec_from_file_location('runtime_pack_export_policy',Path(__file__).with_name('export_policy.py'))
    policy=importlib.util.module_from_spec(spec);spec.loader.exec_module(policy)
    export=policy.export_plan(source,platform)
    blocked=[entry for entry in export['blocked'] if owned(entry['path'])]
    if blocked:raise ValueError('Upgrade source contains candidate credentials: '+', '.join(x['path'] for x in blocked))
    desired={path:value for path,value in export['files'].items() if owned(path)}
    if '.agents/harness/version.json' not in desired:raise ValueError('Upgrade source needs a version manifest')
    lock=safe_path(root,'context/state/coordinator.lock');lock.parent.mkdir(parents=True,exist_ok=True)
    with lock.open('a+') as stream:
        try:fcntl.flock(stream,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:raise ValueError('Another coordinator holds the state lock')
        try:
            baseline_path=safe_path(root,'context/tooling-baseline.json')
            if not baseline_path.is_file():baseline_path=safe_path(root,'context/template-export.json')
            baseline=read(baseline_path).get('files',{}) if baseline_path.is_file() else {}
            if not baseline:raise ValueError('No export baseline; review and record tooling hashes before upgrading an existing client')
            changes=[];conflicts=[]
            for rel in sorted(set(desired)|{path for path in baseline if owned(path)}):
                dest=safe_path(root,rel)
                current=sha(dest) if dest.is_file() else None
                wanted=desired.get(rel)
                if current==wanted:continue
                if current!=baseline.get(rel):
                    conflicts.append(rel);continue
                changes.append({'path':rel,'before':current,'after':wanted,'action':'remove' if wanted is None else 'write'})
            result={'version':read(source/'.agents/harness/version.json')['version'],'changes':changes,'conflicts':conflicts,'applied':False}
            if not apply:return result
            if conflicts:raise ValueError('Client tooling conflicts; preserve and merge these files: '+', '.join(conflicts))
            backup='context/tooling-backups/'+str(uuid.uuid4())
            if changes:
                safe_path(root,backup).mkdir(parents=True)
                atomic(safe_path(root,backup+'/plan.json'),(json.dumps(result,indent=2)+'\n').encode())
                for change in changes:
                    rel=change['path'];dest=safe_path(root,rel)
                    if dest.is_file():
                        saved=safe_path(root,backup+'/'+rel);saved.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(dest,saved)
                    if change['after'] is None:dest.unlink()
                    else:
                        src=safe_path(source,rel);data=src.read_bytes()
                        if hashlib.sha256(data).hexdigest()!=change['after']:raise ValueError('Upgrade source changed during apply: '+rel)
                        mode=src.stat().st_mode & 0o777
                        atomic(dest,data);dest.chmod(mode)
            atomic(safe_path(root,'context/tooling-baseline.json'),(json.dumps({'version':result['version'],'files':desired},indent=2,sort_keys=True)+'\n').encode())
            result.update({'applied':True,'backup':backup if changes else None,'next':'Run resume/reconcile, regenerate inventory, and run harness checks; application sources were not upgraded.'})
            return result
        finally:fcntl.flock(stream,fcntl.LOCK_UN)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[2])
    group=p.add_mutually_exclusive_group(required=True)
    group.add_argument('--check-peer',type=Path)
    group.add_argument('--upgrade-from',type=Path)
    p.add_argument('--apply',action='store_true',help='Apply a conflict-free tooling-only upgrade; default is a reviewable plan')
    args=p.parse_args()
    try:
        result=parity(args.root,args.check_peer) if args.check_peer else upgrade(args.upgrade_from,args.root,args.apply)
        print(json.dumps(result,indent=2));return int(not result.get('passed',True) or bool(result.get('conflicts')))
    except (ValueError,OSError,KeyError) as exc:
        print(json.dumps({'outcome':'failed','error':str(exc)}));return 1

if __name__=='__main__':raise SystemExit(main())
