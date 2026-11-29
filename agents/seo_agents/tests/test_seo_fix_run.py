import json
from datetime import datetime

from seo_agents.seo_fix.fix_run import EXIT_PARTIAL, FixRun
from test_seo_fix_support import change, make_repo, write_fail_check, write_report

NOW = datetime(2026, 11, 29, 15, 30)


def _two_file_setup(tmp_path, name_file=True):
    root = make_repo(tmp_path)
    a_before = (root / 'src' / 'product.tsx').read_bytes()
    b_before = (root / 'src' / 'b.tsx').read_bytes()
    write_report(root, [change('A', 'src/product.tsx', 'title: "Product"', 'title: "Rings"'),
                        change('B', 'src/b.tsx', 'export const b = 1;', 'export const b = BROKEN;')])
    write_fail_check(root, name_file=name_file)
    return root, a_before, b_before


def _assert_only_b_rolled_back(root, a_before, b_before, result):
    assert result.exit_code == EXIT_PARTIAL
    changes = result.result['changes']
    assert changes['A']['status'] == 'applied' and changes['A']['checks'] == 'passed'
    assert changes['B']['status'] == 'rolled_back'
    assert 'TS2304' in changes['B']['error']
    assert (root / 'src' / 'b.tsx').read_bytes() == b_before
    backups = root / 'context' / 'seo' / 'fix-backups' / '20261129-1530'
    assert (backups / 'B' / 'src' / 'b.tsx').read_bytes() == b_before
    assert (backups / 'A' / 'src' / 'product.tsx').read_bytes() == a_before
    assert (root / 'src' / 'product.tsx').read_bytes() == a_before.replace(b'title: "Product"', b'title: "Rings"')
    assert result.result['checks'][0]['status'] == 'passed'
    assert result.result['checks_initial'][0]['status'] == 'failed'


def test_rollback_restores_only_the_failing_change(tmp_path):
    root, a_before, b_before = _two_file_setup(tmp_path)
    result = FixRun(root, now=NOW).execute()
    _assert_only_b_rolled_back(root, a_before, b_before, result)
    ledger = json.loads((root / 'context' / 'seo' / 'fix-ledger.json').read_text())
    assert ledger['changes']['B']['status'] == 'rolled_back'


def test_rollback_isolates_when_output_names_no_file(tmp_path):
    root, a_before, b_before = _two_file_setup(tmp_path, name_file=False)
    result = FixRun(root, now=NOW).execute()
    _assert_only_b_rolled_back(root, a_before, b_before, result)


def test_same_file_rollback_keeps_earlier_change(tmp_path):
    root = make_repo(tmp_path)
    write_report(root, [change('top', 'src/product.tsx', 'import { formatPageTitle }', 'import { BROKEN }', 1),
                        change('low', 'src/product.tsx', 'className="product"', 'className="pdp"', 8)])
    write_fail_check(root)
    result = FixRun(root, now=NOW).execute()
    changes = result.result['changes']
    assert changes['low']['status'] == 'applied'
    assert changes['top']['status'] == 'rolled_back'
    text = (root / 'src' / 'product.tsx').read_text()
    assert 'className="pdp"' in text and 'BROKEN' not in text and 'import { formatPageTitle }' in text


def test_preexisting_failure_is_not_rolled_back(tmp_path):
    root = make_repo(tmp_path)
    (root / 'src' / 'b.tsx').write_text('BROKEN\n')
    from test_seo_fix_support import sh
    sh(root, 'git', 'commit', '-qam', 'broken')
    write_report(root, [change('A', 'src/product.tsx', 'title: "Product"', 'title: "Rings"')])
    write_fail_check(root, name_file=False)
    result = FixRun(root, now=NOW).execute()
    assert result.result['changes']['A']['status'] == 'applied'
    assert result.result['changes']['A']['checks'] == 'failed'
    assert result.exit_code == EXIT_PARTIAL


def test_missing_tool_is_unavailable_not_failure(tmp_path):
    root = make_repo(tmp_path)
    write_report(root, [change('A', 'src/product.tsx', 'title: "Product"', 'title: "Rings"')])
    (root / 'context' / 'seo' / 'fix.config.json').write_text(json.dumps(
        {'checks': [{'name': 'nope', 'cmd': ['definitely-not-a-tool-xyz', '--x']}]}))
    result = FixRun(root, now=NOW).execute()
    assert result.exit_code == 0
    assert result.result['checks'][0]['status'] == 'unavailable'
    assert result.result['changes']['A']['checks'] == 'unavailable'


def test_only_and_depends_on(tmp_path):
    root = make_repo(tmp_path)
    write_report(root, [
        {**change('img', 'hero.png', 'x', 'y'), 'op': 'convert_asset', 'status': 'proposed',
         'asset': {'src': 'missing.png', 'dest': 'missing.webp'}},
        {**change('src', 'src/product.tsx', 'title: "Product"', 'title: "Rings"'), 'status': 'proposed',
         'depends_on': ['img']},
        change('other', 'theme.php', "return 'Shop';", "return 'Heeman';")])
    result = FixRun(root, only=['img', 'src'], no_checks=True, now=NOW).execute()
    changes = result.result['changes']
    assert set(changes) == {'img', 'src'}
    assert changes['img']['status'] == 'conflict'
    assert changes['src']['status'] == 'skipped' and changes['src']['reason'].startswith('dependency:img')
    assert result.exit_code == EXIT_PARTIAL


def test_invalid_report_and_unknown_only_exit_2(tmp_path):
    root = make_repo(tmp_path)
    assert FixRun(root, no_checks=True, now=NOW).execute().exit_code == 2           # no report
    write_report(root, [change('A', 'src/product.tsx', 'title: "Product"', 'x')])
    assert FixRun(root, only=['nope'], no_checks=True, now=NOW).execute().exit_code == 2


def test_c1_nested_changes_json_is_read(tmp_path):
    root = make_repo(tmp_path)
    import hashlib
    sha = hashlib.sha256((root / 'src' / 'product.tsx').read_bytes()).hexdigest()
    path = root / 'context' / 'seo' / 'changes.json'
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps([{'id': 'chg_0123456789ab', 'status': 'approved', 'applier': 'code',
                                 'op': 'replace_snippet', 'requirement': 'content', 'severity': 'major',
                                 'field': 'head.title', 'rationale': 'r',
                                 'code': {'file': 'src/product.tsx', 'file_sha256': sha, 'line': 4,
                                          'old_snippet': 'title: "Product"', 'new_snippet': 'title: "Rings"'}}]))
    result = FixRun(root, no_checks=True, now=NOW).execute()
    assert result.exit_code == 0
    assert result.result['changes']['chg_0123456789ab']['status'] == 'applied'
    assert result.result['report'] == 'context/seo/changes.json'
