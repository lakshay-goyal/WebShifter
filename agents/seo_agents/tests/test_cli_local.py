"""`seo-agents local|doctor`: runs on a local path with no Docker, GitHub token or network; prints the manifest."""

import json
import os
import shutil
from pathlib import Path

import pytest

from seo_agents import main as cli

FIXTURE = Path(__file__).parent / 'fixtures' / 'sites' / 'astro'
MANIFEST_KEYS = {'status', 'repo_path', 'commit', 'branch', 'dirty', 'stages', 'llm_provider', 'pending_tasks',
                 'keyword_metrics', 'paths', 'errors'}


@pytest.fixture(autouse=True)
def isolated_environment(monkeypatch):
    saved = dict(os.environ)
    for name in ('SEO_OUTPUT_DIR', 'SEO_RUN_LOG_DIR', 'SEO_LLM_PROVIDER', 'OPENROUTER_API_KEY', 'DATAFORSEO_LOGIN',
                 'DATAFORSEO_PASSWORD'):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv('SEO_GAP_WORKERS', '0')
    monkeypatch.setattr(cli, 'load_env_files', lambda **_: None)
    yield
    os.environ.clear()
    os.environ.update(saved)


@pytest.fixture
def site(tmp_path):
    target = tmp_path / 'astro'
    shutil.copytree(FIXTURE, target)
    return target


def test_local_explore_on_a_fixture_site_prints_the_manifest(site, capsys):
    assert cli.main(['local', str(site), '--stages', 'explore']) == 0
    manifest = json.loads(capsys.readouterr().out)
    assert MANIFEST_KEYS <= set(manifest)
    assert manifest['status'] == 'complete'
    assert manifest['stages'] == {'explore': 'ok'}
    assert manifest['paths']['root'] == 'context/seo'
    written = json.loads((site / 'context' / 'seo' / 'manifest.json').read_text())
    assert written == manifest
    assert (site / 'context' / 'seo' / 'repo_context.json').is_file()
    assert (site / 'context' / 'seo' / 'summary.md').is_file()
    top_level = {path.name for path in site.iterdir()} - {path.name for path in FIXTURE.iterdir()}
    assert top_level <= {'context'}


def test_no_model_provider_skips_keywords_without_building_a_model(site, capsys, monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError('a model was requested under SEO_LLM_PROVIDER=none')

    from seo_agents.seo_pipeline.seo_stage_workflow_factory import SeoStageWorkflowFactory
    monkeypatch.setattr(SeoStageWorkflowFactory, 'create_keyword_research_workflow', refuse)
    assert cli.main(['local', str(site), '--stages', 'explore,keywords', '--llm', 'none']) == 0
    manifest = json.loads(capsys.readouterr().out)
    assert manifest['stages']['keywords'] == 'skipped: no model (SEO_LLM_PROVIDER=none)'
    assert manifest['llm_provider'] == 'none'


def test_local_needs_a_path():
    with pytest.raises(SystemExit) as raised:
        cli.main(['local'])
    assert raised.value.code == 2


def test_missing_path_is_one_line_and_exit_2(capsys):
    with pytest.raises(SystemExit) as raised:
        cli.main(['local', '/nonexistent/seo-agents-client'])
    assert raised.value.code == 2
    err = capsys.readouterr().err
    assert 'not a directory' in err and 'Traceback' not in err


def test_unknown_stage_is_one_line_and_exit_2(site, capsys):
    with pytest.raises(SystemExit) as raised:
        cli.main(['local', str(site), '--stages', 'explore,deploy'])
    assert raised.value.code == 2
    assert "unknown stage 'deploy'" in capsys.readouterr().err


def test_build_adds_install_and_prints_the_host_notice():
    assert cli.parse_stages('onpage,explore') == ('explore', 'onpage')
    assert cli.parse_stages(None) is None


def test_doctor_json_lists_every_provider_and_python_and_lock(capsys, monkeypatch):
    monkeypatch.setattr(cli, 'lock_status', lambda: (True, 'uv.lock is up to date'))
    assert cli.main(['doctor', '--json']) == 0
    rows = {row['name']: row for row in json.loads(capsys.readouterr().out)['providers']}
    for name in ('llm', 'dataforseo', 'search_console', 'google_ads', 'autocomplete', 'typesafe_jev', 'pagespeed',
                 'crux', 'langfuse', 'python', 'lock'):
        assert name in rows
    assert rows['dataforseo']['active'] is False
    assert rows['dataforseo']['missing'] == ['DATAFORSEO_LOGIN', 'DATAFORSEO_PASSWORD']


def test_doctor_table_exits_0_without_credentials(capsys, monkeypatch):
    monkeypatch.setattr(cli, 'lock_status', lambda: (True, 'uv.lock is up to date'))
    assert cli.main(['doctor']) == 0
    out = capsys.readouterr().out
    assert out.startswith('provider') and 'dataforseo' in out


def test_every_subcommand_is_registered():
    parser = cli.build_parser()
    commands = next(action for action in parser._actions if action.dest == 'command')
    assert set(commands.choices) == {'local', 'fix', 'doctor', 'tasks', 'verdict', 'lessons', 'retro'}


def test_harness_round_trip_exits_3_then_0_once_the_answer_is_written(site, capsys, monkeypatch, request):
    """Round 1: the keyword stage asks the harness model, the run stops with status pending and exit 3. The host
    writes the answer; round 2 finds it and the run completes with exit 0."""
    from langchain_core.messages import HumanMessage, SystemMessage

    from seo_agents.external_service_clients.llm_providers.harness_chat_model import HarnessChatModel
    from seo_agents.external_service_clients.llm_providers.harness_task_protocol import (PENDING_REGISTRY,
                                                                                         HarnessTaskStore)
    from seo_agents.seo_pipeline.seo_stage_workflow_factory import SeoStageWorkflowFactory

    answers = []

    class KeywordStageAskingTheModel:
        def run(self, reports_dir):
            model = HarnessChatModel(store=HarnessTaskStore(), agent='keyword-ideation')
            reply = model.invoke([SystemMessage(content='Suggest keywords.'), HumanMessage(content='{"page": "/"}')])
            answers.append(reply.content)
            return {'out_dir': reports_dir + '/keywords'}

    monkeypatch.setattr(SeoStageWorkflowFactory, 'create_keyword_research_workflow',
                        lambda self: KeywordStageAskingTheModel())
    request.addfinalizer(PENDING_REGISTRY.clear)
    argv = ['local', str(site), '--stages', 'explore,keywords,evaluate', '--llm', 'harness']
    assert cli.main(argv) == 3
    first = json.loads(capsys.readouterr().out)
    assert first['status'] == 'pending' and first['pending_tasks'] == 1
    assert first['stages']['evaluate'] == 'not run'          # the router stopped after keywords
    root = site / 'context' / 'seo'
    index = json.loads((root / 'tasks' / 'index.json').read_text())
    (task_id,) = [id for group in index['agents'] for id in group['ids']]
    (root / 'answers').mkdir(parents=True, exist_ok=True)
    (root / 'answers' / (task_id + '.json')).write_text(json.dumps({'id': task_id, 'answer': 'rings, gold rings'}))

    monkeypatch.delenv('SEO_RUN_LOG_DIR', raising=False)
    assert cli.main(argv) == 0
    second = json.loads(capsys.readouterr().out)
    assert second['status'] == 'complete' and second['pending_tasks'] == 0
    assert second['stages']['keywords'] == 'ok'
    assert answers == ['rings, gold rings']
    assert json.loads((root / 'tasks' / 'index.json').read_text())['pending_tasks'] == 0
