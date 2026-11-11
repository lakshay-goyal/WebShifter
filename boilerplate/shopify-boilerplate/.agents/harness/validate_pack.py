#!/usr/bin/env python3
"""Dependency-free portability/link/schema-syntax checks for the installed skill pack."""
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[2]
errors=[]
skills=sorted((root/'.agents/skills').glob('ecom-*/SKILL.md'))
for p in skills:
    data=p.read_text()
    if not data.startswith('---\n'): errors.append(str(p)+': missing frontmatter');continue
    front=data.split('---',2)[1]
    name=re.search(r'^name:\s*(.+)$',front,re.M)
    if not name or name.group(1).strip()!=p.parent.name: errors.append(str(p)+': incorrect skill name')
    if not re.search(r'^description:\s*\S+',front,re.M): errors.append(str(p)+': missing description')
    for doc in p.parent.rglob('*.md'):
        for link in re.findall(r'\]\(([^)]+)\)',doc.read_text()):
            if '://' in link or link.startswith('#'): continue
            target=link.split('#')[0].strip('<>')
            if not (doc.parent/target).exists(): errors.append(str(doc)+': broken link '+target)
for p in (root/'.agents/harness').rglob('*.json'):
    try: json.loads(p.read_text())
    except ValueError as e: errors.append(str(p)+': '+str(e))
if len(skills)!=18: errors.append('Expected 18 workflow skills, found '+str(len(skills)))
print(json.dumps({'skills':len(skills),'outcome':'failed' if errors else 'passed','errors':errors},indent=2))
raise SystemExit(bool(errors))
