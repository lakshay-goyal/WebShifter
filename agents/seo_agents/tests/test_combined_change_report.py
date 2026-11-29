"""The run's one change list: on-page + site-level changes merged by id (idempotently), report.md, and the
previous-pages snapshot the lifecycle check reads."""

import json

from seo_agents.seo_fix.approved_changes import load_approved_changes
from seo_agents.seo_reporting import combined_change_report as report


def change(cid, severity='major', requirement='R1', applier='code', status='approved'):
    return {'id': cid, 'severity': severity, 'requirement': requirement, 'applier': applier, 'status': status,
            'rationale': 'why ' + cid, 'field': 'f', 'op': 'replace_snippet',
            'code': {'file': 'app/x.tsx', 'file_sha256': '', 'old_snippet': 'a', 'new_snippet': 'b'}}


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


def test_merge_holds_both_lists_once_and_is_idempotent(tmp_path):
    write(tmp_path / 'report.json', {'schema': 'seo-changes/2.0', 'run_date': '2026-11-29', 'counts': {},
                                     'changes': [change('chg_a', 'minor'), change('chg_b')],
                                     'unlocated': [{'id': 'chg_u'}]})
    write(tmp_path / 'site-checks' / 'changes.json',
          {'schema': 'seo-change-v2', 'changes': [change('chg_b'), change('chg_s', 'critical', 'R9', 'admin_migration')]})
    first = report.merge_change_lists(tmp_path)
    assert [c['id'] for c in first] == ['chg_s', 'chg_b', 'chg_a']
    again = report.merge_change_lists(tmp_path)
    assert [c['id'] for c in again] == [c['id'] for c in first]
    data = json.loads((tmp_path / 'report.json').read_text())
    assert data['merged_from'] == {'onpage': 2, 'site_checks': ['chg_s']}
    assert data['counts']['severity'] == {'critical': 1, 'major': 1, 'minor': 1}
    assert data['unlocated'] == [{'id': 'chg_u'}]
    assert json.loads((tmp_path / 'changes.json').read_text()) == data['changes']
    write(tmp_path / 'site-checks' / 'changes.json', {'changes': []})  # site change fixed since: it leaves the list
    assert [c['id'] for c in report.merge_change_lists(tmp_path)] == ['chg_b', 'chg_a']
    assert {c.id for c in load_approved_changes(tmp_path / 'report.json')} == {'chg_a', 'chg_b'}


def test_report_md_lists_changes_content_performance_migrations_and_degraded_mode(tmp_path):
    write(tmp_path / 'site-checks' / 'changes.json', {'changes': [change('chg_s', 'critical', 'R9', 'admin_migration')]})
    write(tmp_path / 'keywords' / 'summary.json', {'degraded': True, 'metrics_unavailable_reason': 'no DataForSEO key'})
    write(tmp_path / 'content' / 'index.json', {'pages': {'home': {'url': '/', 'status': 'stale'},
                                                          'faq': {'url': '/faq', 'status': 'fresh'}}})
    write(tmp_path / 'content' / 'home.json', {'next_action': 'refresh the copy', 'intent': {'degraded': False}})
    write(tmp_path / 'content' / 'faq.json', {'intent': None})
    (tmp_path / 'performance').mkdir()
    (tmp_path / 'performance' / 'summary.md').write_text('# perf')
    report.merge_change_lists(tmp_path, provisional=True)
    text = (tmp_path / 'report.md').read_text()
    for expected in ('`chg_s`', 'no DataForSEO key', '`home` /: stale', '`faq` /faq: no intent block',
                     'performance/summary.md', 'Admin migrations', 'Provisional'):
        assert expected in text, expected


def test_snapshot_keeps_only_a_complete_runs_pages(tmp_path):
    write(tmp_path / 'site_model' / 'index.json', {'pages': [{'id': 'p1', 'url': '/products/a'}]})
    write(tmp_path / 'site_model' / 'pages' / 'p1.json', {'url': '/products/a', 'template': '/products/:handle'})
    write(tmp_path / 'manifest.json', {'status': 'pending'})
    assert report.snapshot_previous_pages(tmp_path) is None
    write(tmp_path / 'manifest.json', {'status': 'complete', 'commit': 'abc'})
    path = report.snapshot_previous_pages(tmp_path)
    assert json.loads(path.read_text())['pages'][0]['template'] == '/products/:handle'


def test_site_stage_never_raises(tmp_path):
    assert report.run_site_level_stage(tmp_path / 'missing', tmp_path)['changes'] == 0
    write(tmp_path / 'site_model' / 'index.json', {'pages': [{'id': 'p1'}]})
    write(tmp_path / 'site_model' / 'pages' / 'p1.json', {'url': '/'})
    summary = report.run_site_level_stage(tmp_path / 'missing', tmp_path)
    assert 'error' in summary or summary['changes'] >= 0
