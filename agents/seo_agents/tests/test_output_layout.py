"""OutputLayout: one output root per client (<client>/context/seo by default; --out, then SEO_OUTPUT_DIR override it),
and the agent never reads its own output back as site source."""

from pathlib import Path

from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.repository_snapshot import RepositorySnapshotTool
from seo_agents.shared.workflow_support.output_layout import OutputLayout, output_root_for


def test_default_root_is_context_seo_under_the_client(tmp_path):
    assert output_root_for(tmp_path, environment={}) == tmp_path.resolve() / 'context' / 'seo'


def test_out_flag_beats_the_setting_which_beats_the_default(tmp_path):
    env = {'SEO_OUTPUT_DIR': str(tmp_path / 'from-env')}
    assert output_root_for(tmp_path, str(tmp_path / 'from-flag'), environment=env) == (tmp_path / 'from-flag').resolve()
    assert output_root_for(tmp_path, None, environment=env) == (tmp_path / 'from-env').resolve()
    assert output_root_for(tmp_path, None, environment={'SEO_OUTPUT_DIR': ''}) == tmp_path.resolve() / 'context' / 'seo'


def test_layout_paths(tmp_path):
    layout = OutputLayout(tmp_path)
    assert layout.reports_dir == tmp_path
    assert layout.onpage_dir == tmp_path / 'onpage'
    assert layout.tasks_dir == tmp_path / 'tasks'
    assert layout.answers_dir == tmp_path / 'answers'
    assert layout.runs_dir == tmp_path / 'runs'
    assert layout.migration_dir == tmp_path / 'admin-migration'
    assert layout.ledger_path == tmp_path / 'fix-ledger.json'
    assert layout.manifest_path == tmp_path / 'manifest.json'
    assert layout.repo_context_path == tmp_path / 'repo_context.json'


def test_snapshot_skips_context_seo_but_keeps_src_context(tmp_path):
    (tmp_path / 'context' / 'seo' / 'exploration').mkdir(parents=True)
    (tmp_path / 'context' / 'seo' / 'exploration' / 'pages.json').write_text('{"title": "own report"}')
    (tmp_path / 'src' / 'context').mkdir(parents=True)
    (tmp_path / 'src' / 'context' / 'Cart.tsx').write_text('export const Cart = () => null;\n')
    (tmp_path / 'package.json').write_text('{"name": "x"}')
    files = RepositorySnapshotTool().capture(str(tmp_path))['files']
    assert 'src/context/Cart.tsx' in files
    assert not any(Path(path).as_posix().startswith('context/seo') for path in files)
