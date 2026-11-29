"""Change schema v2 (spec C1): make_change cuts an exact before/after snippet with the file hash, ids survive moved
lines, appliers follow the target, and the report writer emits one flat, uncapped, schema-valid changes.json."""

import hashlib
import json
from pathlib import Path

import pytest

from seo_agents.seo_fix.change_schema import JSON_SCHEMA, validate_change
from seo_agents.seo_optimization.change_proposals import change_operations
from seo_agents.seo_optimization.change_proposals.change_record_v2 import (applier_for, change_record_v2, snippet_for,
                                                                          stable_change_id)
from seo_agents.seo_optimization.change_proposals.page_change_proposals import NEEDS_INPUT, PROPOSED, make_change
from seo_agents.seo_optimization.optimization_report_output.onpage_report_writer import write_changes_json
from seo_agents.seo_optimization.seo_check_framework.seo_check_factory import (REQUIREMENT_BY_CHECK, SeoCheckFactory,
                                                                             requirement_for_check, run_order_with_extras)

SOURCE = '\n'.join([
    'import { Layout } from "./layout";',
    '',
    'export function meta() {',
    '  return [',
    '    { title: "Product" },',
    '    { name: "description", content: "Shop the product." },',
    '  ];',
    '}',
    '',
    'export default function Page() {',
    '  return <Layout />;',
    '}',
    '',
])


@pytest.fixture
def repo(tmp_path):
    (tmp_path / 'app' / 'routes').mkdir(parents=True)
    (tmp_path / 'app' / 'routes' / 'product.tsx').write_text(SOURCE)
    return tmp_path


def ctx_for(repo, **extra):
    return {'page_id': 'products-x', 'repo_root': str(repo), 'fingerprint': {'primary': 'react-router'}, **extra}


def title_target(line=5, col=14):
    edit = {'kind': 'literal', 'file': 'app/routes/product.tsx', 'line': line, 'col': col, 'end_col': col + 7,
            'verify': 'grounded'}
    return change_operations.target_of(edit)


def title_change(repo, ctx=None, current='Product', target=None):
    return make_change(ctx or ctx_for(repo), 'page_plan', 'head.title', current, 'Teak Bowl | Shop', op='set_text',
                       target=target or title_target(), rationale='Title ignores the product.', requirement='content')


def test_make_change_cuts_the_cited_span_with_context_and_hash(repo):
    change = title_change(repo)
    code = change['code']
    assert code['file'] == 'app/routes/product.tsx' and code['line'] == 5
    assert code['old_snippet'] == '    { title: "Product" },'
    assert code['new_snippet'] == '    { title: "Teak Bowl | Shop" },'
    assert code['context_before'] == '\nexport function meta() {\n  return [\n'
    assert code['context_after'] == '\n    { name: "description", content: "Shop the product." },\n  ];\n}'
    assert code['file_sha256'] == hashlib.sha256((repo / 'app/routes/product.tsx').read_bytes()).hexdigest()
    assert SOURCE.count(code['old_snippet']) == 1
    assert change['status'] == PROPOSED


def test_id_is_stable_when_a_blank_line_is_inserted_above(repo):
    first = change_record_v2(title_change(repo), ['products-x'])
    (repo / 'app/routes/product.tsx').write_text('\n' + SOURCE)
    moved = change_record_v2(title_change(repo, target=title_target(line=6)), ['products-x'])
    assert first['id'] == moved['id']
    assert first['legacy_id'] != moved['legacy_id']


def test_span_that_is_not_current_needs_input(repo):
    change = title_change(repo, current='Something else')
    assert change['status'] == NEEDS_INPUT
    assert 'code' not in change
    assert change['evidence']['reference']['mismatch'] is True


def test_snippet_widens_until_unique(tmp_path):
    (tmp_path / 'a.html').write_text('<p>Hi</p>\n<h1>Hi</h1>\n<p>Hi</p>\n<h1>Hi</h1>\n<footer>x</footer>\n')
    code = snippet_for(tmp_path, {'file': 'a.html', 'line': 4, 'col': 4, 'end_col': 6}, 'Hi', 'Hello')
    text = (tmp_path / 'a.html').read_text()
    assert text.count(code['old_snippet']) == 1
    assert code['new_snippet'].endswith('<h1>Hello</h1>\n<footer>x</footer>')


def test_applier_for_maps_cms_data_and_platform_targets():
    assert applier_for({'op': 'platform_config', 'target': {'kind': 'platform'}}) == 'platform'
    assert applier_for({'op': 'set_text', 'target': {'kind': 'cms', 'scope': 'data'}}) == 'admin_migration'
    assert applier_for({'op': 'set_text', 'target': {'scope': 'data'}}, 'shopify') == 'admin_migration'
    assert applier_for({'op': 'set_text', 'target': {'scope': 'data'}}, 'wordpress') == 'admin_migration'
    assert applier_for({'op': 'set_text', 'target': {'scope': 'data'}}) == 'code'
    assert applier_for({'op': 'set_text', 'target': {'scope': 'literal'}}, 'shopify') == 'code'
    assert applier_for({'op': 'set_text', 'applier': 'admin_migration'}) == 'admin_migration'


def test_requirement_and_severity_fallbacks(repo):
    change = make_change(ctx_for(repo), 'image_format', 'img.src', 'a.jpg', 'a.webp', op='set_attr', impact='high')
    record_ = change_record_v2({**change, 'applier': 'admin_migration',
                                'admin': {'platform': 'shopify', 'resource': 'product', 'handle': 'x', 'field': 'media',
                                          'value': 'a.webp'}}, ['products-x'])
    assert record_['requirement'] == 'webp' and record_['severity'] == 'major' and record_['op'] == 'admin_value'
    assert requirement_for_check('performance') == 'speed' and requirement_for_check('intent') == 'other'
    assert set(REQUIREMENT_BY_CHECK.values()) <= set(JSON_SCHEMA['properties']['requirement']['enum'])


def test_stable_change_id_shape():
    sid = stable_change_id('content', 'head.title', 'a.tsx', '  x   y ', 'set_text')
    assert sid == stable_change_id('content', 'head.title', 'a.tsx', 'x y', 'set_text')
    assert validate_change({'id': sid, 'requirement': 'content', 'severity': 'info', 'applier': 'platform',
                            'op': 'platform_config', 'field': 'f', 'rationale': 'r', 'status': 'proposed'}) == []


def qa_state(page_changes, site_changes=()):
    contexts = {pid: {'page_id': pid} for pid in page_changes}
    results = {pid: {'qa': {'data': {'changes': changes[:15], 'changes_more': changes[15:]}}}
               for pid, changes in page_changes.items()}
    return {'contexts': contexts, 'results': results, 'site': {'changes': list(site_changes)}, 'run_date': '2026-11-29'}


def many_changes(repo, n):
    lines = [f'<p>line number {i}</p>' for i in range(n)]
    (repo / 'many.html').write_text('\n'.join(lines) + '\n')
    out = []
    for i in range(n):
        target = change_operations.target_of({'kind': 'literal', 'file': 'many.html', 'line': i + 1, 'col': 3,
                                              'end_col': 3 + len(f'line number {i}'), 'verify': 'grounded'})
        out.append(make_change(ctx_for(repo), 'content_quality', 'body.p', f'line number {i}', f'Line {i}.', op='set_text',
                               target=target, rationale='clearer copy'))
    return out


def test_changes_json_is_flat_uncapped_and_schema_valid(repo, tmp_path):
    changes = many_changes(repo, 40)
    platform = make_change(None, 'technical', 'platform.prerender', None, 'on', op='platform_config',
                           target=change_operations.platform_target('hosting', 'oxygen'), rationale='prerender')
    unlocated = make_change(ctx_for(repo), 'page_plan', 'head.title', None, 'New', op='set_text', rationale='no target')
    out = tmp_path / 'out'
    write_changes_json(out, qa_state({'p1': changes + [unlocated]}, [platform]))
    records = json.loads((out / 'changes.json').read_text())
    report = json.loads((out / 'report.json').read_text())
    assert isinstance(records, list) and len(records) == 41
    assert len(records) + len(report['unlocated']) == 42
    assert all(validate_change({k: v for k, v in r.items() if k != 'check'}) == [] for r in records)
    assert len({r['id'] for r in records}) == len(records)
    for r in records:
        if r['applier'] == 'code':
            text = (repo / r['code']['file']).read_text()
            assert text.count(r['code']['old_snippet']) == 1
    jsonschema = pytest.importorskip('jsonschema')
    for r in records:
        jsonschema.validate(r, JSON_SCHEMA)


def test_two_runs_on_an_unchanged_repo_produce_the_same_ids(repo, tmp_path):
    for run in ('a', 'b'):
        write_changes_json(tmp_path / run, qa_state({'p1': many_changes(repo, 5)}))
    ids = [{r['id'] for r in json.loads((tmp_path / run / 'changes.json').read_text())} for run in ('a', 'b')]
    assert ids[0] == ids[1]


def test_shared_change_is_written_once_with_every_page(repo, tmp_path):
    change = title_change(repo)
    write_changes_json(tmp_path, qa_state({'p1': [change], 'p2': [dict(change)]}))
    records = json.loads((tmp_path / 'changes.json').read_text())
    assert len(records) == 1 and records[0]['page_ids'] == ['p1', 'p2']


def test_admin_migration_entries_are_written_but_never_executed(repo, tmp_path):
    code = title_change(repo)
    admin = make_change(ctx_for(repo), 'page_plan', 'head.title', 'Product', 'Teak Bowl', op='set_text',
                        applier='admin_migration', depends_on=[code['id']], rationale='admin owned',
                        admin={'platform': 'shopify', 'resource': 'product', 'handle': 'teak-bowl', 'field': 'seo.title',
                               'value': 'Teak Bowl'})
    write_changes_json(tmp_path, qa_state({'p1': [code, admin]}))
    records = {r['applier']: r for r in json.loads((tmp_path / 'changes.json').read_text())}
    assert records['admin_migration']['depends_on'] == [records['code']['id']]
    migration = json.loads((tmp_path / 'admin-migration' / 'audit-2026-11-29.json').read_text())
    assert migration['executed'] is False and migration['entries'][0]['field'] == 'seo.title'
    assert 'SHOPIFY_ADMIN_TOKEN' in (tmp_path / 'admin-migration' / 'shopify-import.mjs').read_text()


def test_extra_checks_registration_point_inserts_after_anchor():
    assert run_order_with_extras(('a', 'b', 'qa'), [(type('X', (), {'name': 'x'}), 'a')]) == ('a', 'x', 'b', 'qa')
    assert run_order_with_extras(('a', 'qa'), [(type('Y', (), {'name': 'y'}), 'missing')]) == ('a', 'y', 'qa')
    assert SeoCheckFactory().run_order[-1] == 'qa'


def test_workflow_infers_repo_root(tmp_path):
    from seo_agents.seo_optimization.seo_optimization_workflow import repo_root_of_reports
    (tmp_path / 'context' / 'seo').mkdir(parents=True)
    assert repo_root_of_reports(tmp_path / 'context' / 'seo') == str(tmp_path.resolve())
    assert repo_root_of_reports(tmp_path / 'seo_reports') == str(tmp_path.resolve())
    assert repo_root_of_reports(tmp_path / 'elsewhere') is None


def test_sibling_attribute_span_removes_or_adds_the_other_attribute(tmp_path):
    """A rel / aria-label fix targets the link's href span (span_attr): rel is found on the line and removed whole;
    an absent aria-label is added right after the href value."""
    (tmp_path / 'a.tsx').write_text('<p>x</p>\n<a href="/jackets" rel="nofollow">More</a>\n<a href="/cart"><svg /></a>\n')
    edit = {'file': 'a.tsx', 'line': 2, 'col': 9, 'end_col': 17, 'attr': 'href', 'verify': 'grounded'}
    rel = change_operations.target_of(edit, attr='rel')
    assert rel['span_attr'] == 'href'
    assert snippet_for(tmp_path, rel, 'nofollow', None, 'remove')['new_snippet'] == '<a href="/jackets">More</a>'
    label = change_operations.target_of({**edit, 'line': 3, 'col': 9, 'end_col': 14}, attr='aria-label')
    code = snippet_for(tmp_path, label, None, 'Cart', 'set_attr')
    assert code['new_snippet'] == '<a href="/cart" aria-label="Cart"><svg /></a>'


def test_computed_title_call_is_replaced_with_a_literal(tmp_path):
    """A route title rendered by formatPageTitle("Home", shopName) has no literal span; the call is the target."""
    src = 'export function meta() {\n  return [\n    { title: formatPageTitle("Home", shopName) },\n  ];\n}\n'
    (tmp_path / 'home.tsx').write_text(src)
    target = {'file': 'home.tsx', 'line': 3, 'kind': 'literal', 'verified': True}
    code = snippet_for(tmp_path, target, 'Home · Heeman', 'Heeman Office Chairs: Shop Every Range', 'set_text')
    assert not code.get('mismatch')
    assert code['new_snippet'] == '    { title: "Heeman Office Chairs: Shop Every Range" },'
    unrelated = snippet_for(tmp_path, target, 'Collections · Heeman', 'X', 'set_text')
    assert unrelated['mismatch']
