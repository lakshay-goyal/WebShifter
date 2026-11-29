"""E8: the retro packet, the patch proposal validator and the patch gate (on a throwaway git repo, never the real one)."""

import json
import subprocess
import tempfile
import unittest
from argparse import Namespace
from datetime import datetime, timezone
from pathlib import Path

from seo_agents.agent_evaluation.llm_judge.improvement_plan_validation import validate_patch_proposal
from seo_agents.agent_evaluation.retro.benchmark_candidates import BenchmarkCandidateWriter
from seo_agents.agent_evaluation.retro.benchmark_runners import BaselineCache
from seo_agents.agent_evaluation.retro.patch_gate import PatchGate
from seo_agents.agent_evaluation.retro.retro_command import run_retro
from seo_agents.agent_evaluation.retro.retro_packet import RetroPacketBuilder

SCORES = 'src/seo_agents/shared/config/signal_profiles/scores.txt'


def diff_for(path, old_lines, new_lines):
    hunk = [f'@@ -1,{len(old_lines)} +1,{len(new_lines)} @@'] + ['-' + l for l in old_lines] + ['+' + l for l in new_lines]
    return '\n'.join([f'--- a/{path}', f'+++ b/{path}', *hunk]) + '\n'


def proposal(diff, target='image_alt'):
    return {'target_metric': target, 'rationale': 'image_alt misses lazy images', 'unified_diff': diff,
            'expected_delta': '+0.05 F1 on image_alt'}


def stub_benchmark(engine_dir, split):
    """F1 per check read from the scores file of the (work)tree being measured."""
    scores = dict(line.split('=') for line in (Path(engine_dir) / SCORES).read_text().split())
    return {'by_check': {check: {'f1': float(value)} for check, value in scores.items()},
            'micro': {'f1': 0.5}, 'decoy_hits': [], 'pending': []}


def git(repo, *args):
    return subprocess.run(['git', '-C', str(repo), '-c', 'user.name=t', '-c', 'user.email=t@t', *args],
                          capture_output=True, text=True, check=True).stdout


class ValidatePatchProposalTest(unittest.TestCase):
    def test_rejects_a_diff_touching_the_pipeline(self):
        diff = diff_for('src/seo_agents/seo_pipeline/run.py', ['a = 1'], ['a = 2'])
        with self.assertRaisesRegex(ValueError, 'outside the allowlist: src/seo_agents/seo_pipeline/run.py'):
            validate_patch_proposal(proposal(diff))

    def test_rejects_a_non_numeric_config_edit(self):
        diff = diff_for('src/seo_agents/utils/config.py', ['SEO_EVAL_PASS = 0.6'], ['SEO_EVAL_PASS = os.environ["X"]'])
        with self.assertRaisesRegex(ValueError, 'numeric constants'):
            validate_patch_proposal(proposal(diff))

    def test_accepts_a_numeric_config_edit_and_a_signal_profile_edit(self):
        config = diff_for('src/seo_agents/utils/config.py', ['SEO_EVAL_PASS = 0.6'], ['SEO_EVAL_PASS = 0.65'])
        self.assertEqual(validate_patch_proposal(proposal(config))['target_metric'], 'image_alt')
        profile = diff_for('src/seo_agents/shared/config/signal_profiles/react.json', ['{"a": 1}'], ['{"a": 2}'])
        self.assertIn('+++ b/src/seo_agents/shared/config/signal_profiles/react.json',
                      validate_patch_proposal(proposal(profile))['unified_diff'])

    def test_requires_every_field(self):
        with self.assertRaisesRegex(ValueError, 'rationale is required'):
            validate_patch_proposal({'target_metric': 'x', 'unified_diff': 'y', 'expected_delta': 'z'})


class PatchGateTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='seo-gate-test-'))
        self.repo = self.tmp / 'repo'
        engine = self.repo / 'agents' / 'seo_agents'
        (engine / SCORES).parent.mkdir(parents=True)
        (engine / SCORES).write_text('link_hygiene=0.91\nimage_alt=0.80\n')
        (self.repo / 'clients' / 'acme').mkdir(parents=True)
        (self.repo / 'clients' / 'acme' / 'index.html').write_text('<html></html>\n')
        subprocess.run(['git', 'init', '-q', '-b', 'main', str(self.repo)], check=True)
        git(self.repo, 'add', '-A')
        git(self.repo, 'commit', '-q', '-m', 'init')
        self.failed = self.tmp / 'failed_patches.jsonl'
        self.pytest_calls = []

    def tearDown(self):
        subprocess.run(['rm', '-rf', str(self.tmp)], check=False)

    def gate(self, pytest_code=0):
        def stub_pytest(engine_dir):
            self.pytest_calls.append(engine_dir)
            return pytest_code
        clock = lambda: datetime(2026, 11, 29, 12, 0, 0, tzinfo=timezone.utc)     # noqa: E731
        return PatchGate(self.repo, benchmark=stub_benchmark, pytest=stub_pytest, failed_patches_path=self.failed,
                         cache=BaselineCache(self.tmp / 'cache'), clock=clock)

    def branches(self):
        return git(self.repo, 'branch', '--list', 'seo-retro/*').split()

    def worktrees(self):
        return [line for line in git(self.repo, 'worktree', 'list', '--porcelain').splitlines() if line.startswith('worktree ')]

    def test_accepts_a_patch_that_raises_one_f1_and_keeps_the_others(self):
        diff = diff_for(SCORES, ['link_hygiene=0.91', 'image_alt=0.80'], ['link_hygiene=0.91', 'image_alt=0.85'])
        result = self.gate().try_patch(proposal(diff))
        self.assertTrue(result.accepted, result.reason)
        self.assertEqual(result.branch, 'seo-retro/20261129T120000Z')
        self.assertEqual(self.branches(), ['seo-retro/20261129T120000Z'])
        self.assertEqual(git(self.repo, 'rev-list', '--count', 'main..seo-retro/20261129T120000Z').strip(), '1')
        changed = git(self.repo, 'show', '--name-only', '--format=', result.branch).split()
        self.assertIn('agents/seo_agents/' + SCORES, changed)
        self.assertIn('agents/seo_agents/learnings/lessons.jsonl', changed)   # the motivating lesson rides along
        self.assertFalse(any('clients/' in path for path in changed))
        self.assertTrue(result.worktree_removed)
        self.assertEqual(len(self.worktrees()), 1)                              # only the main checkout
        self.assertEqual((result.before['all']['image_alt'], result.after['all']['image_alt']), (0.8, 0.85))
        self.assertFalse(self.failed.exists())
        self.assertEqual(git(self.repo, 'status', '--porcelain'), '')          # the main checkout is untouched

    def test_rejects_a_patch_that_lowers_any_f1(self):
        diff = diff_for(SCORES, ['link_hygiene=0.91', 'image_alt=0.80'], ['link_hygiene=0.86', 'image_alt=0.95'])
        result = self.gate().try_patch(proposal(diff))
        self.assertFalse(result.accepted)
        self.assertEqual(result.reason, 'f1_drop:link_hygiene 0.91->0.86')
        self.assertEqual(self.branches(), [])
        self.assertTrue(result.worktree_removed)
        self.assertEqual(len(self.worktrees()), 1)
        entry = json.loads(self.failed.read_text().splitlines()[-1])
        self.assertEqual(entry['reason'], 'f1_drop:link_hygiene 0.91->0.86')
        self.assertEqual(entry['files'], [SCORES])
        self.assertEqual(len(entry['diff_sha256']), 64)
        self.assertEqual(entry['before']['all']['link_hygiene'], 0.91)

    def test_rejects_failing_tests_and_no_improvement(self):
        diff = diff_for(SCORES, ['link_hygiene=0.91', 'image_alt=0.80'], ['link_hygiene=0.91', 'image_alt=0.85'])
        self.assertEqual(self.gate(pytest_code=1).try_patch(proposal(diff)).reason, 'tests_failed')
        unchanged = diff_for(SCORES, ['link_hygiene=0.91', 'image_alt=0.80'], ['link_hygiene=0.91', 'image_alt=0.80 '])
        self.assertTrue(self.gate().try_patch(proposal(unchanged)).reason.startswith('no_improvement:image_alt'))
        self.assertEqual(self.branches(), [])
        self.assertEqual(len(self.worktrees()), 1)
        self.assertEqual(len(self.failed.read_text().splitlines()), 2)

    def test_an_invalid_proposal_never_creates_a_worktree(self):
        diff = diff_for('src/seo_agents/seo_pipeline/run.py', ['a'], ['b'])
        result = self.gate().try_patch(proposal(diff))
        self.assertTrue(result.reason.startswith('invalid_proposal:'))
        self.assertEqual((self.branches(), len(self.worktrees()), self.pytest_calls), ([], 1, []))


class RetroPacketTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='seo-retro-test-'))
        self.fixtures = self.tmp / 'benchmark'
        (self.fixtures / 'hydrogen-store').mkdir(parents=True)
        (self.fixtures / 'hydrogen-store' / 'defects.json').write_text(json.dumps({'defects': [
            {'id': 'hs-dev-001', 'check': 'image_alt', 'split': 'dev'},
            {'id': 'hs-hold-007', 'check': 'image_alt', 'split': 'holdout'}]}))
        self.client = self.tmp / 'acme-shoes'
        self.seo = self.client / 'context' / 'seo'
        for ts, f1 in (('20261127T000000Z', 0.7), ('20261128T000000Z', 0.8)):
            run = self.seo / 'runs' / ts
            run.mkdir(parents=True)
            (run / 'scorecard.json').write_text(json.dumps({'outcome': {'f1': f1}, 'fix': {}, 'process': {}}))
        (run / 'evaluation_report.json').write_text(json.dumps({'results': [
            {'evaluator': 'a', 'outcome': 'passed', 'score': 1.0, 'summary': 'ok'},
            {'evaluator': 'b', 'outcome': 'failed', 'score': 0.2, 'summary': 'bad', 'findings': [{'message': 'm'}]}]}))
        (self.client / 'src').mkdir(parents=True)
        (self.client / 'src' / 'page.html').write_text(
            '\n'.join(f'<p>line {n} acme-shoes https://acme-shoes.com/x</p>' for n in range(1, 61)))
        (self.seo / 'feedback').mkdir()
        events = [{'ts': '2026-11-28T10:00:00Z', 'change_id': 'c1', 'check': 'image_alt', 'file': 'src/page.html',
                   'line': 40, 'decision': 'rejected', 'reason': 'false_positive'},
                  {'ts': '2026-11-28T10:00:00Z', 'change_id': 'c2', 'check': 'meta', 'decision': 'applied'}]
        (self.seo / 'feedback.jsonl').write_text('\n'.join(json.dumps(e) for e in events) + '\n')
        (self.seo / 'feedback' / 'c1.diff').write_text('-alt=""\n+alt="Shoe"\n')
        self.bench = {'by_check': {'image_alt': {'f1': 0.8}}, 'micro': {'f1': 0.8}, 'decoy_hits': [],
                      'misses': [{'id': 'hs-dev-001', 'check': 'image_alt'}, {'id': 'hs-hold-007', 'check': 'image_alt'}],
                      'pending': ['hs-hold-007 not scored']}

    def tearDown(self):
        subprocess.run(['rm', '-rf', str(self.tmp)], check=False)

    def builder(self):
        return RetroPacketBuilder(benchmark=lambda engine_dir, split: self.bench, fixtures_dir=self.fixtures,
                                  failed_patches_path=self.tmp / 'failed.jsonl')

    def test_holdout_ids_never_appear_in_the_packet(self):
        packet = self.builder().build(self.seo)
        text = json.dumps(packet)
        self.assertNotIn('hs-hold-007', text)
        self.assertIn('hs-dev-001', text)
        self.assertEqual(packet['scorecards']['latest']['outcome']['f1'], 0.8)
        self.assertEqual(packet['scorecards']['previous']['outcome']['f1'], 0.7)
        self.assertEqual([r['evaluator'] for r in packet['failed_evaluations']], ['b'])
        self.assertEqual([f['decision'] for f in packet['feedback']], ['rejected'])
        self.assertIn('alt="Shoe"', packet['feedback'][0]['diff_excerpt'])

    def test_harness_mode_writes_the_packet_and_asks_for_a_proposal(self):
        class NoProposer:
            def unavailable_reason(self):
                return 'the proposer would be the answering model (provider harness)'

            def propose(self, packet):
                raise AssertionError('no model may be called')

        candidates = BenchmarkCandidateWriter(candidates_dir=self.tmp / '_candidates')
        args = Namespace(path=str(self.client), out=None, proposal=None, dry_run=False, json=False)
        code = run_retro(args, packet_builder=self.builder(), proposer=NoProposer(), candidates=candidates)
        self.assertEqual(code, 0)
        retro = next((self.seo / 'retro').iterdir())
        self.assertEqual(json.loads((retro / 'result.json').read_text())['status'], 'needs_proposal')
        self.assertNotIn('hs-hold-007', (retro / 'packet.json').read_text())
        case = next((self.tmp / '_candidates').iterdir())
        entry = json.loads((case / 'defects.json').read_text())['defects'][0]
        self.assertEqual((entry['check'], entry['decoy'], entry['status']), ('image_alt', True, 'candidate'))
        snippet = (case / 'snippet.html').read_text()
        self.assertEqual(len(snippet.splitlines()), 30)
        self.assertIn('line 40 ', snippet)
        self.assertNotIn('acme', snippet.lower())


if __name__ == '__main__':
    unittest.main()
