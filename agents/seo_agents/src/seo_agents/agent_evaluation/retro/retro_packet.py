"""RetroPacketBuilder: everything the patch proposer reads, from one client's context/seo folder.

    scorecards        runs/<ts>/scorecard.json: the latest and its predecessor (folder names sort by time)
    failed_evaluations runs/<ts>/evaluation_report.json results whose outcome is not 'passed' (latest run that has one)
    feedback          feedback.jsonl events rejected | reverted | edited since the last retro, with
                      feedback/<change_id>.diff excerpts
    benchmark         the dev-split benchmark (by_check, micro, decoy hits, pending, misses)
    failed_patches    the last 10 entries of learnings/failed_patches.jsonl (so they are not proposed again)
    allowed_files     ALLOWED_PATCH_GLOBS

Holdout defect ids are scrubbed from the whole packet: any list item or string that mentions one is dropped.

    RetroPacketBuilder(benchmark=None, fixtures_dir=None, failed_patches_path=None, engine_dir=None).build(seo_dir)
"""

import json
from pathlib import Path

from seo_agents.agent_evaluation.llm_judge.improvement_plan_validation import ALLOWED_PATCH_GLOBS
from seo_agents.agent_evaluation.retro.benchmark_runners import holdout_defect_ids, run_score_fixtures

ENGINE_DIR = Path(__file__).resolve().parents[4]              # agents/seo_agents
FIXTURES_DIR = ENGINE_DIR / 'tests' / 'fixtures' / 'benchmark'
FAILED_PATCHES_PATH = ENGINE_DIR / 'learnings' / 'failed_patches.jsonl'
RETRO_DECISIONS = ('rejected', 'reverted', 'edited')
FAILED_PATCHES_SHOWN = 10
DIFF_EXCERPT_CHARS = 1500
FEEDBACK_LIMIT = 60
MISSES_LIMIT = 60


def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def read_jsonl(path):
    rows = []
    try:
        lines = Path(path).read_text(encoding='utf-8').splitlines()
    except OSError:
        return rows
    for line in lines:
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if isinstance(row, dict):
            rows.append(row)
    return rows


def mentions(value, banned):
    text = value if isinstance(value, str) else json.dumps(value, default=str)
    return any(token in text for token in banned)


def scrubbed(value, banned):
    """`value` with every list item that mentions a banned id dropped whole (a miss, a feedback row), and every dict
    entry whose key or text value mentions one dropped; nested dicts are scrubbed in place."""
    if not banned:
        return value
    if isinstance(value, list):
        return [scrubbed(item, banned) for item in value if not mentions(item, banned)]
    if isinstance(value, dict):
        return {key: scrubbed(item, banned) for key, item in value.items()
                if not mentions(str(key), banned) and not (isinstance(item, str) and mentions(item, banned))}
    return value


class RetroPacketBuilder:
    """Builds the retro packet (a JSON-able dict) for one context/seo folder."""

    def __init__(self, benchmark=None, fixtures_dir=None, failed_patches_path=None, engine_dir=None):
        self.benchmark = benchmark or run_score_fixtures
        self.fixtures_dir = Path(fixtures_dir) if fixtures_dir else FIXTURES_DIR
        self.failed_patches_path = Path(failed_patches_path) if failed_patches_path else FAILED_PATCHES_PATH
        self.engine_dir = Path(engine_dir) if engine_dir else ENGINE_DIR

    def build(self, seo_dir, benchmark_result=None):
        seo_dir = Path(seo_dir)
        holdout = holdout_defect_ids(self.fixtures_dir)
        latest, previous = self.scorecards(seo_dir)
        packet = {'scorecards': {'latest': latest, 'previous': previous},
                  'failed_evaluations': self.failed_evaluations(seo_dir),
                  'feedback': self.feedback(seo_dir),
                  'benchmark': self.dev_benchmark(benchmark_result),
                  'failed_patches': self.failed_patches(),
                  'allowed_files': list(ALLOWED_PATCH_GLOBS)}
        clean = scrubbed(packet, holdout)
        if any(token in json.dumps(clean, default=str) for token in holdout):     # belt and braces
            raise RuntimeError('a holdout defect id survived the packet scrub')
        return clean

    # ------------------------------------------------------------------ sources
    @staticmethod
    def run_dirs(seo_dir):
        runs = seo_dir / 'runs'
        return sorted((path for path in runs.iterdir() if path.is_dir()), key=lambda path: path.name) if runs.is_dir() else []

    def scorecards(self, seo_dir):
        cards = [card for card in (read_json(path / 'scorecard.json') for path in self.run_dirs(seo_dir)) if card]
        return (cards[-1] if cards else None), (cards[-2] if len(cards) > 1 else None)

    def failed_evaluations(self, seo_dir):
        for run_dir in reversed(self.run_dirs(seo_dir)):
            report = read_json(run_dir / 'evaluation_report.json')
            if isinstance(report, dict):
                return [{key: result.get(key) for key in ('evaluator', 'category', 'outcome', 'score', 'summary')}
                        | {'findings': [str(f.get('message') if isinstance(f, dict) else f)[:240]
                                        for f in (result.get('findings') or [])[:4]]}
                        for result in report.get('results') or []
                        if isinstance(result, dict) and result.get('outcome') != 'passed']
        return []

    @staticmethod
    def last_retro_ts(seo_dir):
        retro = seo_dir / 'retro'
        names = sorted(path.name for path in retro.iterdir() if path.is_dir()) if retro.is_dir() else []
        return names[-1] if names else ''

    def feedback(self, seo_dir):
        since = self.last_retro_ts(seo_dir)
        rows = []
        for event in read_jsonl(seo_dir / 'feedback.jsonl'):
            if event.get('decision') not in RETRO_DECISIONS or str(event.get('ts') or '') < since:
                continue
            row = {key: event.get(key) for key in ('ts', 'check', 'requirement', 'file', 'decision', 'reason')}
            excerpt = seo_dir / 'feedback' / (str(event.get('change_id') or '') + '.diff')
            if event.get('change_id') and excerpt.is_file():
                row['diff_excerpt'] = excerpt.read_text(encoding='utf-8', errors='replace')[:DIFF_EXCERPT_CHARS]
            rows.append(row)
        return rows[-FEEDBACK_LIMIT:]

    def dev_benchmark(self, result=None):
        if result is None:
            try:
                result = self.benchmark(self.engine_dir, 'dev')
            except Exception as error:  # noqa: BLE001 - a packet without the benchmark is still useful
                return {'unavailable': str(error)[:300]}
        result = result or {}
        return {'by_check': result.get('by_check') or {}, 'micro': result.get('micro') or {},
                'fix_pass_rate': result.get('fix_pass_rate'), 'decoy_hits': (result.get('decoy_hits') or [])[:MISSES_LIMIT],
                'misses': (result.get('misses') or [])[:MISSES_LIMIT], 'pending': (result.get('pending') or [])[:MISSES_LIMIT]}

    def failed_patches(self):
        return [{key: row.get(key) for key in ('ts', 'target_metric', 'rationale', 'files', 'reason')}
                for row in read_jsonl(self.failed_patches_path)[-FAILED_PATCHES_SHOWN:]]
