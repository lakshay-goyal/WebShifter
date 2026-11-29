"""E7: the lesson stores, suppression with suppressed[], prompt lessons, expiry, three rejections -> a lesson."""

import json
from types import SimpleNamespace

import pytest
from langchain_core.messages import HumanMessage, SystemMessage

from seo_agents import main as cli
from seo_agents.shared.learnings.lesson_store import (LessonStore, apply_lessons, filter_report, glob_regex,
                                                      prompt_preamble)


def lesson(lid, **fields):
    return {'id': lid, 'scope': 'global', 'check': 'hardcoded_content', 'kind': 'suppress',
            'pattern': {'file_glob': 'app/locales/**'}, 'prompt': None, 'hits': 0, 'runs_since_fired': 0,
            'status': 'active', **fields}


def write_global(path, lessons):
    path.write_text(''.join(json.dumps(l) + '\n' for l in lessons))


def write_client(seo, lessons, notes='Brand: keep "Oakline" in every title.\n'):
    seo.mkdir(parents=True, exist_ok=True)
    blocks = ''.join('\n```json\n' + json.dumps(l, indent=2) + '\n```\n' for l in lessons)
    (seo / 'learnings.md').write_text('# SEO learnings\n\n' + notes + blocks)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.delenv('SEO_OUTPUT_DIR', raising=False)
    global_path = tmp_path / 'lessons.jsonl'
    global_path.write_text('')
    monkeypatch.setenv('SEO_LESSONS_GLOBAL_PATH', str(global_path))
    root = tmp_path / 'client'
    (root / 'context' / 'seo').mkdir(parents=True)
    return SimpleNamespace(root=root, seo=root / 'context' / 'seo', global_path=global_path)


def test_client_overrides_global_and_only_active_lessons_load(client):
    write_global(client.global_path, [lesson('L-1', hits=5), lesson('L-2', check='title_tag', status='expired')])
    write_client(client.seo, [lesson('L-C1', scope='client', hits=1, prompt='client wins')])
    loaded = LessonStore.load(client.root)
    assert [l['id'] for l in loaded] == ['L-C1']             # same check + pattern: the client lesson replaces L-1
    assert loaded[0]['scope'] == 'client'


def test_cap_of_30_keeps_the_most_used(client):
    write_global(client.global_path, [lesson('L-%02d' % i, pattern={'file_glob': 'f%d/**' % i}, hits=i)
                                      for i in range(40)])
    loaded = LessonStore.load(client.root)
    assert len(loaded) == 30 and loaded[0]['id'] == 'L-39' and 'L-00' not in {l['id'] for l in loaded}


def test_expiry_after_20_runs_without_firing(client):
    write_client(client.seo, [lesson('L-C1', scope='client', runs_since_fired=18)])
    store = LessonStore(client.root)
    store.record_run({})
    assert store.find('L-C1')['runs_since_fired'] == 19 and LessonStore.load(client.root)
    store.record_run({})
    assert store.find('L-C1')['status'] == 'expired' and LessonStore.load(client.root) == []
    assert 'Oakline' in store.client_path.read_text()       # free text survives the rewrite
    assert cli.main(['lessons', 'restore', 'L-C1', '--root', str(client.root)]) == 0
    assert LessonStore.load(client.root)[0]['runs_since_fired'] == 0


def test_firing_resets_and_counts_hits(client):
    write_global(client.global_path, [lesson('L-1', runs_since_fired=7, hits=2)])
    LessonStore(client.root).record_run({'L-1': 3}, 'run-9')
    fired = LessonStore(client.root).find('L-1')
    assert (fired['hits'], fired['runs_since_fired'], fired['last_fired_run']) == (5, 0, 'run-9')


def test_apply_lessons_suppress_and_allowlist():
    findings = [{'check': 'hardcoded_content', 'file': 'apps/storefront/app/locales/en.json', 'line': 3, 'id': 'a'},
                {'check': 'hardcoded_content', 'file': 'app/routes/x.tsx', 'message': 'literal "Oakline"', 'id': 'b'},
                {'check': 'title_tag', 'file': 'app/locales/en.json', 'id': 'c'},
                {'check': 'hardcoded_content', 'file': 'app/routes/y.tsx', 'message': 'literal "Free shipping"'}]
    lessons = [lesson('L-1'), lesson('L-2', kind='allowlist', pattern={'values': ['Oakline']}),
               lesson('L-3', kind='prompt', prompt='x', pattern={})]
    kept, suppressed = apply_lessons(findings, lessons)
    assert [f.get('id') for f in kept] == ['c', None]
    assert [(s['lesson_id'], s['id']) for s in suppressed] == [('L-1', 'a'), ('L-2', 'b')]


def test_glob_matches_below_leading_folders():
    assert glob_regex('app/locales/*.json').match('apps/storefront/app/locales/en.json')
    assert not glob_regex('app/locales/*.json').match('app/locales/de/en.json')
    assert glob_regex('app/locales/**').match('app/locales/de/en.json')


def test_suppress_lesson_removes_the_finding_and_lists_it_in_suppressed(client):
    write_client(client.seo, [lesson('L-C1', scope='client')])
    kept_change = {'id': 'chg_aaaaaaaaaaa1', 'check': 'title_tag', 'severity': 'major', 'requirement': 'content',
                   'applier': 'code', 'status': 'proposed', 'code': {'file': 'app/routes/x.tsx'}}
    dropped = {**kept_change, 'id': 'chg_bbbbbbbbbbb2', 'check': 'hardcoded_content',
               'requirement': 'hardcoded', 'code': {'file': 'app/locales/en.json', 'line': 4}}
    (client.seo / 'report.json').write_text(json.dumps({'counts': {'requirement': {}}, 'changes': [kept_change, dropped],
                                                        'unlocated': []}))
    (client.seo / 'changes.json').write_text(json.dumps([kept_change, dropped]))
    assert filter_report(client.root, client.seo, run_id='r1') == {'lessons': 1, 'suppressed': 1}
    report = json.loads((client.seo / 'report.json').read_text())
    assert [c['id'] for c in report['changes']] == ['chg_aaaaaaaaaaa1']
    assert report['suppressed'][0]['lesson_id'] == 'L-C1' and report['suppressed'][0]['id'] == 'chg_bbbbbbbbbbb2'
    assert report['counts']['requirement'] == {'content': 1}
    assert [c['id'] for c in json.loads((client.seo / 'changes.json').read_text())] == ['chg_aaaaaaaaaaa1']
    assert LessonStore(client.root).find('L-C1')['hits'] == 1


def test_prompt_lesson_appears_in_the_task_file_only_for_its_check(client):
    from seo_agents.external_service_clients.llm_providers.harness_chat_model import HarnessChatModel
    from seo_agents.external_service_clients.llm_providers.harness_task_protocol import HarnessTaskStore
    write_client(client.seo, [lesson('L-P1', scope='client', check='title_tag', kind='prompt', pattern={},
                                     prompt='Keep the brand name at the end of the title.')])
    messages = [SystemMessage('You write titles.'), HumanMessage('page facts')]
    store = HarnessTaskStore(client.seo)
    task = HarnessChatModel(agent='onpage:title_tag', store=store).build_task(messages)
    assert task.system.startswith('## Lessons for this check') and 'brand name at the end' in task.system
    other = HarnessChatModel(agent='onpage:meta_description', store=store).build_task(messages)
    assert other.system == 'You write titles.'
    assert prompt_preamble('title_tag', client.seo).count('- ') == 1


def test_three_rejections_create_a_client_lesson_and_the_next_audit_suppresses(client, capsys):
    from seo_agents.seo_pipeline.seo_pipeline_orchestrator import SeoPipelineOrchestrator
    changes = [{'id': 'chg_%012x' % i, 'check': 'hardcoded_content', 'requirement': 'hardcoded',
                'code': {'file': 'app/locales/%s.json' % lang, 'old_snippet': 'x', 'new_snippet': 'y'}}
               for i, lang in enumerate(('en', 'de', 'fr', 'es'))]
    (client.seo / 'report.json').write_text(json.dumps({'changes': changes}))
    for c in changes[:2]:
        assert cli.main(['verdict', c['id'], 'reject', '--reason', 'locale microcopy', '--root', str(client.root)]) == 0
    assert LessonStore.load(client.root) == []
    assert cli.main(['verdict', changes[2]['id'], 'reject', '--root', str(client.root)]) == 0
    [created] = LessonStore.load(client.root)
    assert (created['scope'], created['kind'], created['pattern']['file_glob']) == \
        ('client', 'suppress', 'app/locales/*.json')
    assert '```json' in (client.seo / 'learnings.md').read_text()

    # the next audit writes the same findings again; the pipeline post-step drops them
    (client.seo / 'report.json').write_text(json.dumps({'changes': changes, 'unlocated': []}))
    errors = []
    state = SimpleNamespace(repo_path=str(client.root), output_root=str(client.seo))
    SeoPipelineOrchestrator().apply_learned_lessons(state, errors)
    report = json.loads((client.seo / 'report.json').read_text())
    assert errors == [] and report['changes'] == []
    assert {s['lesson_id'] for s in report['suppressed']} == {created['id']} and len(report['suppressed']) == 4
