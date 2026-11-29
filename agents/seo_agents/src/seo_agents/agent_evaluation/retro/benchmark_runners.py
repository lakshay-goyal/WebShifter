"""The two measurements the patch gate takes in a worktree: the defect benchmark and the test suite.

Both are plain callables so tests (and other callers) inject stubs:

    benchmark(engine_dir: Path, split: 'dev' | 'all') -> the score_fixtures.py JSON
        {'by_check': {check: {'f1', ...}}, 'micro': {...}, 'fix_pass_rate', 'decoy_hits': [...], 'pending': [...]}
    pytest(engine_dir: Path) -> exit code (0 = passed)

    BaselineCache(cache_dir)     the unpatched HEAD's benchmark, cached by commit sha and split (system temp dir)
    holdout_defect_ids(fixtures_dir) -> set of defect ids whose split is 'holdout' (never shown to the proposer)
"""

import json
import subprocess
import tempfile
from pathlib import Path

BENCHMARK_TIMEOUT_SECONDS = 3600
PYTEST_TIMEOUT_SECONDS = 3600
DEFAULT_CACHE_DIR = Path(tempfile.gettempdir()) / 'seo-agents-benchmark-cache'
HOLDOUT_SPLIT = 'holdout'


def run_score_fixtures(engine_dir, split):
    """`uv run python scripts/score_fixtures.py --defects --split <split> --json OUT` in `engine_dir`."""
    with tempfile.TemporaryDirectory(prefix='seo-retro-bench-') as scratch:
        out = Path(scratch) / 'benchmark.json'
        completed = subprocess.run(['uv', 'run', 'python', 'scripts/score_fixtures.py', '--defects', '--split', split,
                                    '--json', str(out)], cwd=engine_dir, capture_output=True, text=True,
                                   timeout=BENCHMARK_TIMEOUT_SECONDS, check=False)
        if not out.is_file():
            raise RuntimeError('score_fixtures.py wrote no JSON (exit ' + str(completed.returncode) + '): '
                               + (completed.stderr or completed.stdout)[-600:])
        return json.loads(out.read_text(encoding='utf-8'))


def run_pytest(engine_dir):
    """`uv run pytest -q -x` in `engine_dir` -> its exit code."""
    completed = subprocess.run(['uv', 'run', 'pytest', '-q', '-x', '-p', 'no:cacheprovider'], cwd=engine_dir,
                               capture_output=True, text=True, timeout=PYTEST_TIMEOUT_SECONDS, check=False)
    return completed.returncode


class BaselineCache:
    """<cache_dir>/<sha>-<split>.json: the benchmark of an unpatched commit (it cannot change for a given sha)."""

    def __init__(self, cache_dir=None):
        self.cache_dir = Path(cache_dir) if cache_dir else DEFAULT_CACHE_DIR

    def path(self, sha, split):
        return self.cache_dir / f'{sha}-{split}.json'

    def get(self, sha, split):
        path = self.path(sha, split)
        try:
            return json.loads(path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return None

    def put(self, sha, split, result):
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.path(sha, split).write_text(json.dumps(result, sort_keys=True), encoding='utf-8')


def defect_entries(defects_file):
    """The defect dicts of one defects.json (a list, or {'defects': [...]}), each with the file-level split applied."""
    try:
        data = json.loads(Path(defects_file).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return []
    file_split = data.get('split') if isinstance(data, dict) else None
    entries = data.get('defects', []) if isinstance(data, dict) else data
    return [{'split': file_split, **entry} for entry in entries if isinstance(entry, dict)] if isinstance(entries, list) else []


def holdout_defect_ids(fixtures_dir):
    """Every defect id with split 'holdout' under <fixtures_dir>/<fixture>/defects.json (candidates excluded)."""
    ids = set()
    root = Path(fixtures_dir)
    if not root.is_dir():
        return ids
    for defects_file in sorted(root.glob('*/defects.json')):
        if defects_file.parent.name.startswith('_'):
            continue
        for entry in defect_entries(defects_file):
            if entry.get('split') == HOLDOUT_SPLIT and str(entry.get('id') or '').strip():
                ids.add(str(entry['id']).strip())
    return ids
