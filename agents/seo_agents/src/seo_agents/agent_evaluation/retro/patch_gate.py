"""PatchGate: try one proposed engine patch in a scratch git worktree and keep it only if it measurably helps.

    wt = <tmp>/seo-retro-<ts>
    git -C <repo> worktree add --no-checkout -b seo-retro/<ts> <wt> HEAD
    git -C <wt> sparse-checkout set agents/seo_agents && git -C <wt> checkout     (no clients/, no boilerplate/)
    before = benchmark of the unpatched worktree (cached by HEAD sha)
    git -C <wt> apply --check --directory=agents/seo_agents patch.diff && git apply ...
    pytest in <wt>/agents/seo_agents, then the benchmark again (after)

Accepted iff pytest exits 0, no check's F1 drops on the full benchmark (split all), decoy hits do not increase, the
target metric's dev F1 rises by more than 0 and, when the benchmark reports a holdout block, it does not drop there.
Accepted: the lesson is appended to learnings/lessons.jsonl (unless the diff already does) and ONE commit is made on
the worktree's branch seo-retro/<ts>; a human merges or deletes it. Rejected: the branch is deleted and the attempt
is appended to learnings/failed_patches.jsonl. The worktree is always removed. The gate never touches a client repo,
never merges and never pushes.

    PatchGate(repo_root, engine_rel='agents/seo_agents', benchmark=None, pytest=None, failed_patches_path=None,
              cache=None, clock=None).try_patch(proposal) -> GateResult
"""

import hashlib
import json
import shutil
import subprocess
import tempfile
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from seo_agents.agent_evaluation.llm_judge.improvement_plan_validation import patch_files, validate_patch_proposal
from seo_agents.agent_evaluation.retro.benchmark_runners import BaselineCache, run_pytest, run_score_fixtures

ENGINE_REL = 'agents/seo_agents'
REPO_ROOT = Path(__file__).resolve().parents[6]                 # the agency repo (agents/seo_agents has no .git)
FAILED_PATCHES_PATH = REPO_ROOT / ENGINE_REL / 'learnings' / 'failed_patches.jsonl'
BRANCH_PREFIX = 'seo-retro/'
LESSONS_REL = 'learnings/lessons.jsonl'
EPSILON = 1e-9
COMMITTER = ['-c', 'user.name=seo-agents retro', '-c', 'user.email=seo-agents-retro@localhost']


@dataclass
class GateResult:
    accepted: bool
    reason: str                       # 'accepted' or why not: tests_failed | f1_drop:<check> a->b | no_improvement | ...
    branch: str | None = None         # the kept seo-retro/<ts> branch (accepted only)
    commit: str | None = None
    diff_stat: str = ''
    target_metric: str = ''
    before: dict = field(default_factory=dict)      # {'all': {check: f1}, 'dev': {check: f1}, 'decoy_hits': n}
    after: dict = field(default_factory=dict)
    worktree_removed: bool = False

    def to_json_dict(self):
        return asdict(self)


def f1_table(result):
    """{check: f1} of a score_fixtures result, plus 'micro' when present."""
    table = {check: float(row.get('f1') or 0.0) for check, row in ((result or {}).get('by_check') or {}).items()
             if isinstance(row, dict)}
    micro = (result or {}).get('micro')
    if isinstance(micro, dict) and micro.get('f1') is not None:
        table['micro'] = float(micro['f1'])
    return table


def holdout_table(result):
    holdout = ((result or {}).get('by_split') or {}).get('holdout')
    return f1_table(holdout) if isinstance(holdout, dict) else None


def decoy_count(result):
    hits = (result or {}).get('decoy_hits')
    return len(hits) if isinstance(hits, list) else int(hits or 0)


def metric_name(target):
    name = str(target).strip()
    for prefix in ('f1:', 'f1_', 'F1 '):
        if name.startswith(prefix):
            name = name[len(prefix):]
    return name.removesuffix(' f1').removesuffix('.f1').strip()


def fmt(value):
    return f'{round(value, 4):g}'


def gate_reason(target, before, after):
    """None when the measured patch passes the metric rules, else the rejection reason.
    before / after: PatchGate.measure() results ({'raw_all', 'all': {check: f1}, 'f1': dev {check: f1}})."""
    drops = [f"{check} {fmt(value)}->{fmt(after['all'].get(check, 0.0))}" for check, value in sorted(before['all'].items())
             if after['all'].get(check, 0.0) < value - EPSILON]
    if drops:
        return 'f1_drop:' + '; '.join(drops)
    decoys_before, decoys_after = decoy_count(before['raw_all']), decoy_count(after['raw_all'])
    if decoys_after > decoys_before:
        return f'decoy_hits_up:{decoys_before}->{decoys_after}'
    name = metric_name(target)
    if name not in before['f1'] and name not in after['f1']:
        return 'unknown_target_metric:' + name
    dev_before, dev_after = before['f1'].get(name, 0.0), after['f1'].get(name, 0.0)
    if dev_after <= dev_before + EPSILON:
        return f'no_improvement:{name} {fmt(dev_before)}->{fmt(dev_after)}'
    holdout_before, holdout_after = holdout_table(before['raw_all']), holdout_table(after['raw_all'])
    if holdout_before is not None and holdout_after is not None and \
            holdout_after.get(name, 0.0) < holdout_before.get(name, 0.0) - EPSILON:
        return 'holdout_drop:' + name
    return None


class PatchGate:
    """Applies, measures and keeps or discards one patch proposal."""

    def __init__(self, repo_root=None, engine_rel=ENGINE_REL, benchmark=None, pytest=None, failed_patches_path=None,
                 cache=None, clock=None):
        self.repo_root = Path(repo_root) if repo_root else REPO_ROOT
        self.engine_rel = engine_rel.strip('/')
        self.benchmark = benchmark or run_score_fixtures
        self.pytest = pytest or run_pytest
        self.failed_patches_path = Path(failed_patches_path) if failed_patches_path else FAILED_PATCHES_PATH
        self.cache = cache if cache is not None else BaselineCache()
        self.clock = clock or (lambda: datetime.now(timezone.utc))

    # ------------------------------------------------------------------ git
    def git(self, cwd, *args, check=True):
        completed = subprocess.run(['git', '-C', str(cwd), *args], capture_output=True, text=True, check=False)
        if check and completed.returncode != 0:
            raise RuntimeError('git ' + ' '.join(args[:3]) + ' failed: ' + (completed.stderr or completed.stdout)[-400:])
        return completed

    # ------------------------------------------------------------------ the gate
    def try_patch(self, proposal):
        ts = self.clock().strftime('%Y%m%dT%H%M%SZ')
        try:
            proposal = validate_patch_proposal(proposal)
        except ValueError as error:
            return self.reject(ts, proposal if isinstance(proposal, dict) else {}, 'invalid_proposal:' + str(error), {}, {})
        branch = BRANCH_PREFIX + ts
        scratch = Path(tempfile.mkdtemp(prefix='seo-retro-'))
        worktree = scratch / ('seo-retro-' + ts)
        result, created = None, False
        try:
            sha = self.git(self.repo_root, 'rev-parse', 'HEAD').stdout.strip()
            self.git(self.repo_root, 'worktree', 'add', '--no-checkout', '-b', branch, str(worktree), 'HEAD')
            created = True
            if self.engine_rel:
                self.git(worktree, 'sparse-checkout', 'set', self.engine_rel)
            self.git(worktree, 'checkout')
            engine_dir = worktree / self.engine_rel if self.engine_rel else worktree
            before = self.measure(engine_dir, sha)
            result = self.apply_and_judge(ts, proposal, worktree, engine_dir, branch, before)
            return result
        except Exception as error:  # noqa: BLE001 - any failure is a rejection with its reason, never a kept branch
            result = self.reject(ts, proposal, 'gate_error:' + str(error)[:300], {}, {})
            return result
        finally:
            removed = self.cleanup(worktree, scratch, branch if created and not (result and result.accepted) else None)
            if result is not None:
                result.worktree_removed = removed

    def measure(self, engine_dir, sha=None):
        """{'raw_all', 'all': {check: f1}, 'dev'/'f1': {check: f1}} of the benchmark in `engine_dir`."""
        raw = {}
        for split in ('all', 'dev'):
            cached = self.cache.get(sha, split) if sha else None
            raw[split] = cached if cached is not None else self.benchmark(engine_dir, split)
            if sha and cached is None:
                self.cache.put(sha, split, raw[split])
        return {'raw_all': raw['all'], 'all': f1_table(raw['all']), 'f1': f1_table(raw['dev'])}

    def apply_and_judge(self, ts, proposal, worktree, engine_dir, branch, before):
        diff = proposal['unified_diff']
        patch_path = worktree.parent / 'patch.diff'
        patch_path.write_text(diff, encoding='utf-8')
        directory = ['--directory=' + self.engine_rel] if self.engine_rel else []
        if self.git(worktree, 'apply', '--check', *directory, str(patch_path), check=False).returncode != 0:
            return self.reject(ts, proposal, 'apply_failed', self.summary(before), {})
        self.git(worktree, 'apply', *directory, str(patch_path))
        code = self.pytest(engine_dir)
        if int(getattr(code, 'returncode', code)) != 0:
            return self.reject(ts, proposal, 'tests_failed', self.summary(before), {})
        after = self.measure(engine_dir)
        reason = gate_reason(proposal['target_metric'], before, after)
        if reason:
            return self.reject(ts, proposal, reason, self.summary(before), self.summary(after))
        if LESSONS_REL not in patch_files(diff):
            self.append_lesson(engine_dir, ts, proposal, branch)
        self.git(worktree, 'add', '-A', '--', self.engine_rel or '.')
        message = (f"seo-retro: {metric_name(proposal['target_metric'])} ({proposal['expected_delta']})\n\n"
                   f"{proposal['rationale']}\n\nGated by seo-agents retro: tests passed, no F1 drop. Review before merging.")
        self.git(worktree, *COMMITTER, 'commit', '--no-verify', '-q', '-m', message)
        commit = self.git(worktree, 'rev-parse', 'HEAD').stdout.strip()
        stat = self.git(worktree, 'show', '--stat', '--format=', 'HEAD').stdout.strip()
        return GateResult(True, 'accepted', branch=branch, commit=commit, diff_stat=stat,
                          target_metric=proposal['target_metric'], before=self.summary(before), after=self.summary(after))

    @staticmethod
    def summary(measured):
        return {'all': measured['all'], 'dev': measured['f1'], 'decoy_hits': decoy_count(measured['raw_all'])}

    @staticmethod
    def append_lesson(engine_dir, ts, proposal, branch):
        path = engine_dir / LESSONS_REL
        path.parent.mkdir(parents=True, exist_ok=True)
        row = {'ts': ts, 'lesson': proposal['rationale'], 'check': metric_name(proposal['target_metric']),
               'source': 'retro', 'branch': branch}
        with path.open('a', encoding='utf-8') as handle:
            handle.write(json.dumps(row, ensure_ascii=False) + '\n')

    def reject(self, ts, proposal, reason, before, after):
        diff = str(proposal.get('unified_diff') or '')
        entry = {'ts': ts, 'target_metric': proposal.get('target_metric'), 'rationale': proposal.get('rationale'),
                 'diff_sha256': hashlib.sha256(diff.encode('utf-8')).hexdigest(), 'files': patch_files(diff),
                 'reason': reason, 'before': before, 'after': after}
        self.failed_patches_path.parent.mkdir(parents=True, exist_ok=True)
        with self.failed_patches_path.open('a', encoding='utf-8') as handle:
            handle.write(json.dumps(entry, ensure_ascii=False) + '\n')
        return GateResult(False, reason, target_metric=str(proposal.get('target_metric') or ''), before=before, after=after)

    def cleanup(self, worktree, scratch, branch_to_delete):
        """Remove the worktree (always) and the branch (when given) -> True when the worktree is gone."""
        self.git(self.repo_root, 'worktree', 'remove', '--force', str(worktree), check=False)
        shutil.rmtree(scratch, ignore_errors=True)
        self.git(self.repo_root, 'worktree', 'prune', check=False)
        if branch_to_delete:
            self.git(self.repo_root, 'branch', '-D', branch_to_delete, check=False)
        return not worktree.exists()
