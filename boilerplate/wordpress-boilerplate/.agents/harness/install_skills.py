#!/usr/bin/env python3
"""Expose canonical .agents skills to a project runner without duplicating them."""
import argparse
import re
from pathlib import Path

RUNNERS = ('claude', 'opencode', 'codex')
# Codex reads repository skills from AGENTS.md; this managed block lists every .agents/skills/<name>/SKILL.md.
BEGIN, END = '<!-- skills:begin (install_skills.py) -->', '<!-- skills:end -->'

def skill_dirs(root):
    return [d for d in sorted((root/'.agents/skills').iterdir()) if d.is_dir() and not d.is_symlink() and (d/'SKILL.md').is_file() and not (d/'SKILL.md').is_symlink()]

def install_codex(root, check=False):
    """Rewrite the managed skills index in AGENTS.md (idempotent); .agents/skills stays the only copy."""
    root=Path(root).resolve(); agents=root/'AGENTS.md'
    if agents.is_symlink(): raise ValueError('Refusing symlink: '+str(agents))
    names=[d.name for d in skill_dirs(root)]
    block='\n'.join([BEGIN,'## Skills','','Before a task that matches a skill, read `.agents/skills/<name>/SKILL.md`: '+', '.join('`'+n+'`' for n in names)+'.',END])
    text=agents.read_text() if agents.exists() else ''
    if BEGIN in text and END in text: new=re.sub(re.escape(BEGIN)+r'.*?'+re.escape(END),lambda m:block,text,count=1,flags=re.S)
    else: new=(text.rstrip()+'\n\n' if text.strip() else '')+block+'\n'
    if not check and new!=text: agents.write_text(new)
    return len(names)

def install_one(root, runner, check=False):
    root=Path(root).resolve()
    if runner not in set(RUNNERS): raise ValueError('Unknown runner')
    if runner=='codex': return install_codex(root, check)
    base=root/('.claude' if runner=='claude' else '.opencode')
    for path in [root/'.agents', root/'.agents/skills', root/'.agents/harness', base, base/'skills']:
        if path.is_symlink(): raise ValueError('Refusing symlink ancestor: '+str(path))
    pairs=[(base/'harness',root/'.agents/harness')]
    pairs += [(base/'skills'/d.name,d) for d in skill_dirs(root)]
    for link,target in pairs:
        if link.is_symlink() and link.resolve()==target.resolve(): continue
        if link.exists() or link.is_symlink(): raise ValueError('Refusing to replace existing path: '+str(link))
    if not check:
        import os
        for link,target in pairs:
            if link.is_symlink(): continue
            link.parent.mkdir(parents=True,exist_ok=True)
            link.symlink_to(os.path.relpath(target,link.parent),target_is_directory=True)
    return len(pairs)-1

def install(root, runner, check=False):
    if runner == 'all':
        return sum(install_one(root, r, check) for r in RUNNERS)
    return install_one(root, runner, check)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[2])
    p.add_argument('--runner',choices=[*RUNNERS,'all'],required=True)
    p.add_argument('--check',action='store_true')
    a=p.parse_args()
    try: print(str(install(a.root,a.runner,a.check))+' skills '+('available to link' if a.check else 'linked'))
    except ValueError as e: p.exit(1,str(e)+'\n')
if __name__=='__main__': main()
