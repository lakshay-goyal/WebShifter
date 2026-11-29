import json
from pathlib import Path

import pytest

from seo_agents.seo_fix import client_checks
from seo_agents.seo_fix.approved_changes import load_approved_changes
from seo_agents.seo_fix.change_schema import JSON_SCHEMA, normalize_change, validate_change
from seo_agents.seo_fix.client_checks import detect_checks, detect_platform, files_named, run_checks

GOOD = {'id': 'chg_4be1a09c2f7d', 'requirement': 'content', 'severity': 'major', 'applier': 'code',
        'op': 'replace_snippet', 'field': 'head.title', 'rationale': 'r', 'status': 'approved',
        'code': {'file': 'apps/storefront/app/routes/product.tsx', 'file_sha256': 'ab', 'line': 184,
                 'old_snippet': 'a', 'new_snippet': 'b', 'context_before': 'x\n', 'context_after': '\ny'},
        'depends_on': ['chg_0c7e5d1a9b22']}


def test_schema_accepts_c1_sample_and_new_statuses():
    assert validate_change(GOOD) == []
    for status in ('approved', 'rejected', 'stale'):
        assert validate_change({**GOOD, 'status': status}) == []
    assert 'admin_binding' in JSON_SCHEMA['properties']['op']['enum']
    assert 'admin_migration' in JSON_SCHEMA['properties']['applier']['enum']


@pytest.mark.parametrize('mutate, needle', [
    (lambda r: r.update(id='chg_XYZ'), '$.id'),
    (lambda r: r.pop('rationale'), '$.rationale: required'),
    (lambda r: r.update(severity='huge'), '$.severity'),
    (lambda r: r['code'].pop('file_sha256'), '$.code.file_sha256: required'),
    (lambda r: r['code'].update(line='12'), '$.code.line: expected integer'),
    (lambda r: r.pop('code'), '$.code: required for a code change'),
    (lambda r: r.update(admin={'platform': 'magento', 'resource': 'p', 'field': 'f', 'value': 1}), '$.admin.platform'),
])
def test_schema_rejects(mutate, needle):
    record = json.loads(json.dumps(GOOD))
    mutate(record)
    assert any(e.startswith(needle) for e in validate_change(record)), validate_change(record)


def test_normalize_reads_both_spellings():
    nested = normalize_change(GOOD)
    flat = normalize_change({'id': 'x', 'status': 'approved', 'op': 'replace_snippet', 'file': 'a.tsx',
                             'old_snippet': 'a', 'new_snippet': 'b', 'base_sha256': 'ab',
                             'anchor': {'line': 184, 'before': 'x\n', 'after': '\ny'}})
    assert (nested.file, nested.old_snippet, nested.new_snippet, nested.file_sha256, nested.anchor_line,
            nested.context_before, nested.context_after) == \
           ('apps/storefront/app/routes/product.tsx', 'a', 'b', 'ab', 184, 'x\n', '\ny')
    assert (flat.file, flat.file_sha256, flat.anchor_line, flat.context_before) == ('a.tsx', 'ab', 184, 'x\n')
    assert nested.depends_on == ['chg_0c7e5d1a9b22']
    admin = normalize_change({'id': 'm', 'applier': 'admin_migration', 'op': 'admin_value',
                              'admin': {'platform': 'shopify', 'resource': 'product', 'field': 'seo', 'value': 1}})
    assert admin.migration['admin']['resource'] == 'product' and admin.files == []


def test_loader_filters_sorts_and_reads_pages(tmp_path):
    report = tmp_path / 'report.json'
    report.write_text(json.dumps({'pages': [{'changes': [
        {'id': 'a1', 'status': 'approved', 'file': 'a.tsx', 'anchor': {'line': 3}},
        {'id': 'a2', 'status': 'approved', 'file': 'a.tsx', 'anchor': {'line': 30}},
        {'id': 'r', 'status': 'rejected', 'file': 'a.tsx'}],
        'changes_more': [{'id': 'p', 'status': 'proposed', 'file': 'b.tsx'},
                         {'id': '0', 'status': 'approved', 'file': '0.tsx'}]}],
        'site_changes': [{'id': 'a1', 'status': 'approved', 'file': 'dup.tsx'}]}))
    assert [c.id for c in load_approved_changes(report)] == ['0', 'a2', 'a1']
    assert [c.id for c in load_approved_changes(report, only=['p', 'r'])] == ['r', 'p']
    assert all(c.status == 'approved' for c in load_approved_changes(report, only=['p']))


def _pkg(path: Path, scripts: dict, deps: dict | None = None):
    path.mkdir(parents=True, exist_ok=True)
    (path / 'package.json').write_text(json.dumps({'scripts': scripts, 'dependencies': deps or {}}))


def test_detect_hydrogen(tmp_path):
    _pkg(tmp_path / 'apps' / 'storefront', {'typecheck': 'tsc', 'build': 'x'}, {'@shopify/hydrogen': '2026.10.2'})
    _pkg(tmp_path / 'apps' / 'admin', {'typecheck': 'tsc', 'build': 'x'})
    assert detect_platform(tmp_path) == 'hydrogen'
    specs = detect_checks(tmp_path, ['apps/storefront/app/root.tsx'])
    assert [(s.name, s.cmd, s.cwd) for s in specs] == [
        ('typecheck:storefront', ['bun', 'run', 'typecheck'], 'apps/storefront'),
        ('build:storefront', ['bun', 'run', 'build'], 'apps/storefront')]
    assert len(detect_checks(tmp_path, ['apps/admin/app/x.tsx'])) == 4


def test_detect_wordpress(tmp_path):
    (tmp_path / 'agency.config.json').write_text('{}')
    (tmp_path / 'wordpress').mkdir()
    _pkg(tmp_path, {'check': 'x'})
    specs = detect_checks(tmp_path, ['wordpress/theme/functions.php', 'src/a.ts'])
    assert [s.cmd for s in specs] == [['php', '-l', 'wordpress/theme/functions.php'], ['bun', 'run', 'check']]
    (tmp_path / '.wp-env.json').write_text('{}')
    assert detect_checks(tmp_path, [], with_runtime=True)[-1].name == 'wp-env'


def test_config_override_with_file_placeholder(tmp_path):
    cfg = tmp_path / 'fix.config.json'
    cfg.write_text(json.dumps({'checks': [{'name': 'lint', 'cmd': 'php -l {file}', 'timeout': 30},
                                          {'name': 'all', 'cwd': 'web', 'cmd': ['make', 'check']}]}))
    specs = detect_checks(tmp_path, ['a.php', 'b.php'], config_path=cfg)
    assert [(s.name, s.cmd, s.cwd, s.timeout) for s in specs] == [
        ('lint', ['php', '-l', 'a.php'], '.', 30), ('lint', ['php', '-l', 'b.php'], '.', 30),
        ('all', ['make', 'check'], 'web', 900)]


def test_missing_script_and_tool_are_unavailable(tmp_path, monkeypatch):
    _pkg(tmp_path, {'build': 'x'})
    monkeypatch.setenv('PATH', str(tmp_path / 'nobin'))
    results = run_checks(tmp_path, [client_checks.CheckSpec('check', ['bun', 'run', 'check']),
                                    client_checks.CheckSpec('build', ['bun', 'run', 'build'])])
    assert [r.status for r in results] == ['unavailable', 'unavailable']
    assert not client_checks.checks_failed(results)


def test_files_named_parses_tsc_and_php(tmp_path):
    out = ('app/routes/product.tsx(12,5): error TS2304: Cannot find name\n'
           'PHP Parse error: syntax error in wordpress/theme/functions.php on line 3\n')
    named = files_named(out, tmp_path, 'apps/storefront',
                        ['apps/storefront/app/routes/product.tsx', 'wordpress/theme/functions.php', 'other.ts'])
    assert named == ['apps/storefront/app/routes/product.tsx', 'wordpress/theme/functions.php']


CLIENTS = Path(__file__).resolve().parents[3] / 'clients'


@pytest.mark.skipif(not (CLIENTS / 'heeman-shopify-caramel-arc').is_dir(), reason='client checkout not present')
def test_real_clients_detect_read_only():
    assert detect_platform(CLIENTS / 'heeman-shopify-caramel-arc') == 'hydrogen'
    if (CLIENTS / 'heeman-wordpress').is_dir():
        assert detect_platform(CLIENTS / 'heeman-wordpress') == 'wordpress'
        names = [s.name for s in detect_checks(CLIENTS / 'heeman-wordpress', ['x.php'],
                                               config_path=Path('/nonexistent'))]
        assert names == ['php-lint', 'check']
