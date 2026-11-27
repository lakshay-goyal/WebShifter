import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

HERE = Path(__file__).parent


def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module


budget = load('context_budget')


def tree(root, skills, docs, config):
    for name, text in docs.items():
        path = root / name; path.parent.mkdir(parents=True, exist_ok=True); path.write_text(text)
    for name, text in skills.items():
        path = root / '.agents/skills' / name / 'SKILL.md'; path.parent.mkdir(parents=True, exist_ok=True); path.write_text(text)
    (root / '.agents/harness').mkdir(parents=True, exist_ok=True)
    (root / '.agents/harness/context-budget.json').write_text(json.dumps(config))


class ContextBudgetTests(unittest.TestCase):
    def test_current_tree_is_within_budget(self):
        report, errors = budget.check(HERE.parents[1])
        self.assertEqual(errors, [])
        self.assertTrue(report['stages']['ecom-design']['reading_list'])

    def test_design_stage_reads_brief_and_moves_rules_to_appendix(self):
        report, _ = budget.check(HERE.parents[1])
        design = report['stages']['ecom-design']
        required = [Path(f['path']).name for f in design['required']]
        self.assertEqual(required[:2], ['SKILL.md', 'ART-DIRECTION.md'])
        self.assertIn('DESIGN-BRIEF.md', required)
        self.assertFalse({'CONTRACT.md', 'WORKFLOW.md', 'QUALITY.md'} & set(required))
        appendix = {Path(p).name for p in design['appendix']}
        self.assertTrue({'CONTRACT.md', 'WORKFLOW.md', 'DESIGN.md', 'QUALITY.md', 'THREE-INPUTS.md',
                         'REFERENCE-RESEARCH.md', 'PLATFORM.md'} <= appendix)
        brief = (HERE / 'DESIGN-BRIEF.md').read_text()
        self.assertIn('ART-DIRECTION.md', brief.split('## 1.')[0])
        self.assertLess(len(brief.split()), 1700)

    def test_appendix_excluded_and_unlisted_skill_counts_every_link(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            big = 'rule ' * 3000
            tree(root, {
                'ecom-a': '# A\n\n## Reading list\n\n1. [brief](../../harness/BRIEF.md)\n\nAppendix — enforced by validators:\n\n- [rules](../../harness/RULES.md)\n\n## Body\n\nSee [rules](../../harness/RULES.md).\n',
                'ecom-b': '# B\n\nRead [rules](../../harness/RULES.md) and [brief](../../harness/BRIEF.md).\n',
            }, {'.agents/harness/BRIEF.md': 'brief ' * 100, '.agents/harness/RULES.md': big},
                {'default_stage_budget_tokens': 1000})
            report, errors = budget.check(root)
            self.assertLess(report['stages']['ecom-a']['tokens'], 1000)
            self.assertEqual(report['stages']['ecom-a']['appendix'], ['.agents/harness/RULES.md'])
            self.assertGreater(report['stages']['ecom-b']['tokens'], 4000)
            self.assertEqual(len(errors), 1)
            self.assertIn('ecom-b', errors[0])

    def test_unclassified_link_missing_file_and_pending_reservation(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            tree(root, {
                'ecom-a': '# A\n\n## Reading list\n\n1. `.agents/harness/LATER.md`\n2. `.agents/harness/GONE.md`\n\n## Body\n\nSee [other](../../harness/OTHER.md).\n',
            }, {'.agents/harness/OTHER.md': 'x'},
                {'default_stage_budget_tokens': 5000,
                 'pending_files': {'.agents/harness/LATER.md': {'reserve_tokens': 1200}}})
            report, errors = budget.check(root)
            files = {f['path']: f for f in report['stages']['ecom-a']['required']}
            self.assertEqual(files['.agents/harness/LATER.md']['tokens'], 1200)
            self.assertTrue(any('GONE.md' in e and 'missing' in e for e in errors))
            self.assertTrue(any('OTHER.md' in e and 'neither requires' in e for e in errors))

    def test_stage_ceiling_and_stale_config(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            tree(root, {'ecom-a': '# A\n' + 'word ' * 2000}, {},
                 {'default_stage_budget_tokens': 100,
                  'stages': {'ecom-a': {'budget_tokens': 5000}, 'ecom-gone': {'budget_tokens': 10}}})
            _, errors = budget.check(root)
            self.assertEqual(errors, ['context-budget.json: stage ecom-gone has no SKILL.md'])

    def test_estimate_is_conservative(self):
        self.assertEqual(budget.estimate('one two three'), {'words': 3, 'tokens': 4})
        self.assertEqual(budget.estimate('x' * 400)['tokens'], 100)


if __name__ == '__main__':
    unittest.main()
