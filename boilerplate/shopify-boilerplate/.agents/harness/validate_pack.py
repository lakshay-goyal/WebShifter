#!/usr/bin/env python3
"""Dependency-free portability/link/schema-syntax checks for the installed skill pack."""
import json
import re
from pathlib import Path

root=Path(__file__).resolve().parents[2]
errors=[]
# Context budget: each stage's required reading must stay within context-budget.json.
import importlib.util as _budget_util
_budget_spec=_budget_util.spec_from_file_location('harness_context_budget',Path(__file__).with_name('context_budget.py'))
_budget=_budget_util.module_from_spec(_budget_spec);_budget_spec.loader.exec_module(_budget)
errors+=['context budget: '+e for e in _budget.check(root)[1]]
skills=sorted((root/'.agents/skills').glob('ecom-*/SKILL.md'))
seo_skills=sorted((root/'.agents/skills').glob('seo-*/SKILL.md'))
# Platform-only skills (WordPress: wp-*) get the same frontmatter and link checks.
platform_skills=sorted((root/'.agents/skills').glob('wp-*/SKILL.md'))
for p in skills+seo_skills+platform_skills:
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
if len(skills)!=22: errors.append('Expected 22 workflow skills, found '+str(len(skills)))
if [p.parent.name for p in seo_skills]!=['seo-audit','seo-fix']: errors.append('Expected the seo-audit and seo-fix skills, found '+str([p.parent.name for p in seo_skills]))
# Boilerplate only: the theme baseline must match the shipped theme so client approvals diff against it.
project=root/'context/project.json'
if project.is_file() and str(json.loads(project.read_text()).get('client_id','')).endswith('-template'):
    import importlib.util
    spec=importlib.util.spec_from_file_location('pack_design_record',root/'.agents/harness/design_record.py')
    dr=importlib.util.module_from_spec(spec);spec.loader.exec_module(dr)
    try:
        drift=dr.theme_diff(root,dr.platform(root))['changed']
        if drift: errors.append('theme baseline is stale ('+str(len(drift))+' files, e.g. '+drift[0]['path']+'); run: python3 .agents/harness/cli.py theme-baseline --write')
    except ValueError as exc: errors.append(str(exc))
print(json.dumps({'skills':len(skills),'seo_skills':len(seo_skills),'platform_skills':len(platform_skills),'outcome':'failed' if errors else 'passed','errors':errors},indent=2))
raise SystemExit(bool(errors))
