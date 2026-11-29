"""A9: settings are read when they are used, never copied at import time.

The CLIs load .env inside main() (importing the package has no side effects), so a module-level
`X = setting_text(...)` would freeze the value before .env is loaded and ignore it.
"""

import ast
import importlib
from pathlib import Path

import pytest

PKG = Path(__file__).parents[1] / 'src' / 'seo_agents'
READERS = {'setting_text', 'setting_int', 'setting_float', 'setting_flag', 'setting_default', 'os.environ.get',
           'os.getenv'}
# Import-time reads that still have to move into functions (A9: gap_cache_dir(), adapter_cache_dir(), and the harness
# run id). Strict xfail below: it fails as soon as all of them are fixed, so this list cannot go stale.
KNOWN_IMPORT_TIME_READS = {'codebase_exploration/llm_gap_resolution/gap_task_solver.py',
                           'codebase_exploration/llm_gap_resolution/route_adapter_learner.py',
                           'external_service_clients/llm_providers/harness_task_protocol.py'}


def calls_a_reader(node):
    return any(isinstance(n, ast.Call) and (ast.unparse(n.func) in READERS
                                             or ast.unparse(n.func).split('.')[-1] in READERS)
               for n in ast.walk(node))


def module_level_reads(path, root=PKG):
    tree = ast.parse(path.read_text())
    return [path.relative_to(root).as_posix() + ':' + str(node.lineno) for node in tree.body
            if isinstance(node, (ast.Assign, ast.AnnAssign)) and node.value is not None and calls_a_reader(node.value)]


def modules():
    return sorted(p for p in PKG.rglob('*.py') if '__pycache__' not in p.parts and not p.match('utils/config.py'))


def test_no_module_level_setting_reads():
    hits = [hit for path in modules() if path.relative_to(PKG).as_posix() not in KNOWN_IMPORT_TIME_READS
            for hit in module_level_reads(path)]
    assert hits == []


@pytest.mark.xfail(strict=True, reason='A9 follow-up: GAP_CACHE, CACHE_DIR and _RUN_ID are still read at import time')
def test_known_import_time_reads_are_fixed():
    assert [hit for name in sorted(KNOWN_IMPORT_TIME_READS) for hit in module_level_reads(PKG / name)] == []


def test_the_scanner_sees_a_module_level_read(tmp_path):
    probe = tmp_path / 'probe.py'
    probe.write_text("from seo_agents.utils.config import setting_text\nX = setting_text('SEO_MAX_PAGES')\n"
                     "def later():\n    return setting_text('SEO_MAX_PAGES')\n")
    assert module_level_reads(probe, tmp_path) == ['probe.py:2']


def test_importing_the_package_loads_no_env_file(monkeypatch):
    import seo_agents
    importlib.reload(seo_agents)
    assert 'load_dotenv' not in Path(seo_agents.__file__).read_text()
