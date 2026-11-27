#!/usr/bin/env python3
"""Measure each skill stage's required reading and fail when it exceeds its token budget.

A stage is `.agents/skills/ecom-*/SKILL.md`. Its required reading is the SKILL.md itself
plus the documents its `## Reading list` section names before the appendix line (a line
starting with "Appendix"). Appendix documents are enforced by validators and excluded.
A skill without a reading list counts every document it links, because it tells the
agent to read them. Budgets and pending documents live in `context-budget.json`.
Token estimates are heuristic: max(words * 4/3, characters / 4), rounded up.
"""
import argparse
import json
import math
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
MANIFEST = 'context-budget.json'
LINK = re.compile(r'\]\(([^)\s]+)\)')
CODE_PATH = re.compile(r'`([^`\s]+\.md)`')
HEADING = re.compile(r'^##\s+(.+?)\s*$')
APPENDIX = re.compile(r'^[\s>*_-]*appendix\b', re.I)


def estimate(text):
    words = len(text.split())
    return {'words': words, 'tokens': max(math.ceil(words * 4 / 3), math.ceil(len(text) / 4))}


def _section(text, title):
    lines, inside, found = [], False, False
    for line in text.splitlines():
        heading = HEADING.match(line)
        if heading:
            if inside:
                break
            inside = heading.group(1).strip().lower() == title
            found = found or inside
            continue
        if inside:
            lines.append(line)
    return lines if found else None


def _targets(line, skill_dir, root, code_paths):
    refs = []
    for link in LINK.findall(line):
        if '://' in link or link.startswith(('#', 'mailto:')):
            continue
        refs.append((skill_dir / link.split('#')[0].strip('<>')).resolve())
    if code_paths:
        for path in CODE_PATH.findall(line):
            base = skill_dir if path.startswith('.') and not path.startswith('.agents/') else root
            refs.append((base / path).resolve())
    return [r for r in refs if r.suffix == '.md']


def reading_list(skill, root):
    """Return {'declared': bool, 'required': [Path], 'appendix': [Path], 'unclassified': [Path]}."""
    skill, root = Path(skill).resolve(), Path(root).resolve()
    text = skill.read_text(encoding='utf-8')
    section = _section(text, 'reading list')
    linked = []
    for line in text.splitlines():
        for ref in _targets(line, skill.parent, root, False):
            if ref not in linked:
                linked.append(ref)
    if section is None:
        return {'declared': False, 'required': linked, 'appendix': [], 'unclassified': []}
    required, appendix, in_appendix = [], [], False
    for line in section:
        if APPENDIX.match(line):
            in_appendix = True
        for ref in _targets(line, skill.parent, root, True):
            bucket = appendix if in_appendix else required
            if ref not in required and ref not in appendix:
                bucket.append(ref)
    unclassified = [r for r in linked if r not in required and r not in appendix]
    return {'declared': True, 'required': required, 'appendix': appendix, 'unclassified': unclassified}


def _rel(path, root):
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def check(root=None, manifest=None):
    """Return (report, errors) for every stage under root."""
    root = Path(root or HERE.parents[1]).resolve()
    config = json.loads(Path(manifest or root / '.agents/harness' / MANIFEST).read_text(encoding='utf-8'))
    default = config.get('default_stage_budget_tokens', 4000)
    pending = config.get('pending_files', {})
    stages_config = config.get('stages', {})
    errors, stages = [], {}

    def measure(path):
        rel = _rel(path, root)
        if path.is_file():
            return {'path': rel, **estimate(path.read_text(encoding='utf-8'))}
        if rel in pending:
            return {'path': rel, 'words': 0, 'tokens': int(pending[rel]['reserve_tokens']), 'pending': True}
        errors.append(f'{rel}: required reading is missing (add it or list it under pending_files)')
        return {'path': rel, 'words': 0, 'tokens': 0, 'missing': True}

    for skill in sorted((root / '.agents/skills').glob('ecom-*/SKILL.md')):
        name = skill.parent.name
        listing = reading_list(skill, root)
        files = [measure(skill.resolve())] + [measure(p) for p in listing['required']]
        total = sum(f['tokens'] for f in files)
        budget = stages_config.get(name, {}).get('budget_tokens', default)
        stages[name] = {'tokens': total, 'budget_tokens': budget, 'reading_list': listing['declared'],
                        'required': files, 'appendix': [_rel(p, root) for p in listing['appendix']]}
        if total > budget:
            errors.append(f'{name}: required reading is ~{total} tokens, over its {budget}-token budget. '
                          'Move validator-enforced docs to the Reading list appendix or raise the '
                          'ceiling in context-budget.json with a note.')
        for ref in listing['unclassified']:
            errors.append(f'{name}: links {_rel(ref, root)} but its Reading list neither requires it nor lists it in the appendix')
    for name in sorted(set(stages_config) - set(stages)):
        errors.append(f'context-budget.json: stage {name} has no SKILL.md')
    baseline = config.get('session_baseline')
    report = {'target_stage_tokens': config.get('target_stage_tokens', default), 'stages': stages}
    if baseline:
        files = [measure(root / rel) for rel in baseline.get('files', [])]
        total = sum(f['tokens'] for f in files)
        report['session_baseline'] = {'tokens': total, 'budget_tokens': baseline['budget_tokens'], 'files': files}
        if total > baseline['budget_tokens']:
            errors.append(f'session baseline is ~{total} tokens, over its {baseline["budget_tokens"]}-token budget')
    return report, errors


def table(report):
    rows = [f'{"stage":<20} {"tokens":>7} {"budget":>7}  list  required reading']
    for name, stage in report['stages'].items():
        docs = ', '.join(Path(f['path']).name + ('*' if f.get('pending') else '') for f in stage['required'][1:])
        rows.append(f'{name:<20} {stage["tokens"]:>7} {stage["budget_tokens"]:>7}  {"yes" if stage["reading_list"] else "no ":<4}  SKILL.md, {docs}')
    if 'session_baseline' in report:
        base = report['session_baseline']
        rows.append(f'{"(session baseline)":<20} {base["tokens"]:>7} {base["budget_tokens"]:>7}        '
                    + ', '.join(f['path'] for f in base['files']))
    rows.append('* pending document, counted at its reserved size')
    return '\n'.join(rows)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--root', type=Path, default=HERE.parents[1])
    parser.add_argument('--json', action='store_true', help='print the full JSON report')
    args = parser.parse_args(argv)
    report, errors = check(args.root)
    if args.json:
        print(json.dumps({**report, 'outcome': 'failed' if errors else 'passed', 'errors': errors}, indent=2))
    else:
        print(table(report))
        for error in errors:
            print('ERROR ' + error)
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
