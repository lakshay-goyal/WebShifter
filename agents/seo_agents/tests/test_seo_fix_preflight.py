import json
from datetime import datetime

import pytest

from seo_agents.seo_fix import _runner, git_preflight
from seo_agents.seo_fix.__main__ import main
from seo_agents.seo_fix.git_preflight import ALLOWED_GIT, GitGuardError, GitPreflight, PreflightRefused, git
from test_seo_fix_support import TSX, change, make_repo, sh, write_report

NOW = datetime(2026, 11, 29, 15, 30)


def test_not_a_repo_exits_2(tmp_path, capsys):
    (tmp_path / 'plain').mkdir()
    assert main([str(tmp_path / 'plain'), '--no-checks']) == 2
    assert 'seo-fix needs a git repository' in capsys.readouterr().err


def test_dirty_tree_exits_2_and_modifies_nothing(tmp_path, capsys):
    root = make_repo(tmp_path)
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"')])
    (root / 'theme.php').write_text('<?php // owner edit\n')
    assert main([str(root), '--no-checks']) == 2
    err = capsys.readouterr().err
    assert 'theme.php' in err and 'dirty' in err
    assert (root / 'src' / 'product.tsx').read_text() == TSX
    assert sh(root, 'git', 'branch', '--show-current').strip() == 'main'
    assert not (root / 'context' / 'seo' / 'fix-ledger.json').exists()


def test_allow_dirty_creates_branch_and_dirty_target_conflicts(tmp_path, capsys):
    root = make_repo(tmp_path)
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"'),
                        change('c2', 'theme.php', "return 'Shop';", "return 'Heeman';")])
    (root / 'theme.php').write_text("<?php\nfunction heeman_title() {\n    return 'Shop';\n}\n// owner\n")
    code = main([str(root), '--no-checks', '--allow-dirty'])
    result = json.loads(capsys.readouterr().out)
    assert code == 4
    assert result['dirty_at_start'] == ['theme.php']
    assert result['changes']['c2'] == {'op': 'replace_snippet', 'status': 'conflict', 'reason': 'dirty-file',
                                       'file': 'theme.php'}
    assert result['changes']['c1']['status'] == 'applied'
    assert "return 'Shop'" in (root / 'theme.php').read_text()
    assert sh(root, 'git', 'branch', '--show-current').startswith('seo/enhancement-')


def test_head_unchanged_and_branch_created(tmp_path, capsys):
    root = make_repo(tmp_path)
    head = sh(root, 'git', 'rev-parse', 'HEAD')
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"')])
    assert main([str(root), '--no-checks']) == 0
    result = json.loads(capsys.readouterr().out)
    assert sh(root, 'git', 'rev-parse', 'HEAD') == head
    assert sh(root, 'git', 'log', '-1', '--format=%H').strip() == head.strip()
    assert sh(root, 'git', 'branch', '--show-current').strip().startswith('seo/enhancement-')
    assert result['branch'].startswith('seo/enhancement-')
    assert any(line.endswith('src/product.tsx') for line in result['git_status'])
    assert '1 file changed' in result['diff_stat']
    summary = (root / 'context' / 'seo' / 'fix-summary.md').read_text().strip().splitlines()
    assert summary[-1].startswith('Nothing was committed or pushed.')


def test_branch_name_gets_suffix_when_taken(tmp_path):
    root = make_repo(tmp_path)
    assert GitPreflight.create_branch(root, NOW) == 'seo/enhancement-20261129-1530'
    assert GitPreflight.create_branch(root, NOW) == 'seo/enhancement-20261129-1530-2'
    assert GitPreflight.create_branch(root, NOW) == 'seo/enhancement-20261129-1530-3'


def test_dry_run_no_branch_no_edits(tmp_path, capsys):
    root = make_repo(tmp_path)
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"')])
    assert main([str(root), '--dry-run']) == 0
    result = json.loads(capsys.readouterr().out)
    assert result['dry_run'] is True and result['branch'] is None
    assert result['changes']['c1']['status'] == 'applied'
    assert (root / 'src' / 'product.tsx').read_text() == TSX
    assert sh(root, 'git', 'branch', '--show-current').strip() == 'main'
    assert sorted(p.name for p in (root / 'context' / 'seo').iterdir()) == ['fix-ledger.dry-run.json', 'report.json']


def test_dry_run_on_dirty_tree_reports_dirty_file_conflicts(tmp_path, capsys):
    root = make_repo(tmp_path)
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"'),
                        change('c2', 'theme.php', "return 'Shop';", "return 'Heeman';")])
    dirty_php = "<?php\nfunction heeman_title() {\n    return 'Shop';\n}\n// owner\n// more owner\n// edits\n"
    (root / 'theme.php').write_text(dirty_php)
    status_before = sh(root, 'git', 'status', '--porcelain')
    code = main([str(root), '--dry-run', '--no-checks'])
    result = json.loads(capsys.readouterr().out)
    assert code == 4
    assert result['dry_run'] is True and result['branch'] is None
    assert result['dirty_at_start'] == ['theme.php']
    assert result['changes']['c2'] == {'op': 'replace_snippet', 'status': 'conflict', 'reason': 'dirty-file',
                                       'file': 'theme.php'}
    assert result['changes']['c1']['status'] == 'applied'
    # tree untouched: the owner's edit and the clean file are as they were, still on main
    assert (root / 'theme.php').read_text() == dirty_php
    assert (root / 'src' / 'product.tsx').read_text() == TSX
    assert sh(root, 'git', 'branch', '--show-current').strip() == 'main'
    assert sh(root, 'git', 'status', '--porcelain') == status_before
    # diff_stat is the proposed fix (1 line in product.tsx), not the owner's theme.php diff (3 insertions)
    assert result['diff_stat'] == '1 file changed, 1 insertion(+), 1 deletion(-)'


def test_dry_run_diff_stat_layers_edits_to_one_file(tmp_path, capsys):
    root = make_repo(tmp_path)
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"'),
                        change('c2', 'src/product.tsx', 'className="product"', 'className="pdp"'),
                        {'id': 'c3', 'status': 'approved', 'op': 'create_file', 'file': 'public/robots.txt',
                         'new_snippet': 'User-agent: *\nAllow: /\n'}])
    assert main([str(root), '--dry-run']) == 0
    result = json.loads(capsys.readouterr().out)
    assert {c['status'] for c in result['changes'].values()} == {'applied'}
    assert result['diff_stat'] == '2 files changed, 4 insertions(+), 2 deletions(-)'
    assert (root / 'src' / 'product.tsx').read_text() == TSX
    assert not (root / 'public').exists()


def test_dry_run_dirty_tree_nothing_applied_has_empty_diff_stat(tmp_path, capsys):
    root = make_repo(tmp_path)
    (root / 'theme.php').write_text('<?php // owner edit\n')
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Missing"', 'title: "New"')])
    main([str(root), '--dry-run'])
    result = json.loads(capsys.readouterr().out)
    assert result['changes']['c1']['status'] == 'conflict'
    assert result['diff_stat'] == ''


@pytest.mark.parametrize('args', [['commit', '-m', 'x'], ['push'], ['add', '-A'], ['stash'], ['reset', '--hard'],
                                  ['checkout', '--', 'a'], ['branch', '-D', 'x'], ['switch', 'main'], []])
def test_guard_refuses_disallowed_git(tmp_path, args):
    with pytest.raises(GitGuardError):
        git(tmp_path, *args)


def test_full_run_only_calls_allowed_git(tmp_path, monkeypatch, capsys):
    root = make_repo(tmp_path)
    write_report(root, [change('c1', 'src/product.tsx', 'title: "Product"', 'title: "New"')])
    (root / 'context' / 'seo' / 'fix.config.json').write_text(json.dumps(
        {'checks': [{'name': 'ok', 'cmd': ['git', 'status', '--porcelain']}]}))
    seen: list[list[str]] = []
    real = _runner.run

    def spy(args, cwd, timeout=_runner.DEFAULT_TIMEOUT, env=None, **kw):
        assert timeout and timeout > 0
        if args[0] == 'git':
            seen.append(list(args[1:]))
        return real(args, cwd, timeout, env, **kw)

    monkeypatch.setattr(_runner, 'run', spy)
    monkeypatch.setattr(git_preflight._runner, 'run', spy)
    assert main([str(root)]) == 0
    capsys.readouterr()
    assert seen, 'git was never called'
    assert {a[0] for a in seen} <= ALLOWED_GIT
    flat = {tok for a in seen for tok in a}
    assert not flat & {'add', 'commit', 'push', 'stash', 'reset', 'checkout'}


def test_preflight_refused_is_exception(tmp_path):
    with pytest.raises(PreflightRefused):
        GitPreflight.run(tmp_path, allow_dirty=False)
