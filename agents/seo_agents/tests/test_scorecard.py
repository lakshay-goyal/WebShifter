"""Scorecard (spec E4): <out>/runs/<run_id>/scorecard.json built from the run's report files, the trend.csv row, the
Lighthouse noise band, and the harness `validate-seo` gate reading it without 'not measured' failures."""

import csv
import importlib.util
import json
import shutil
import time
from pathlib import Path

import jsonschema
import pytest

from seo_agents.agent_evaluation.scorecard import scorecard_builder
from seo_agents.agent_evaluation.scorecard.scorecard_builder import (ScorecardBuilder, delta_significant, noise_band,
                                                                     write_scorecard)
from seo_agents.agent_evaluation.scorecard.trend_writer import TREND_COLUMNS, append_trend_row

TESTS = Path(__file__).resolve().parent
FIXTURE = TESTS / 'fixtures' / 'onpage' / 'vite-spa' / 'seo_reports'
SCHEMA = json.loads((Path(scorecard_builder.__file__).parent / 'scorecard.schema.json').read_text())
HARNESS_SEO = TESTS.parents[2] / 'boilerplate' / 'wordpress-boilerplate' / '.agents' / 'harness' / 'seo.py'
RUN_ID = '20261129T141200Z-abcd1234'


def stub_lab(perf, seo, perf_runs):
    """A parsed Lighthouse lab record as LighthouseAuditor stores it (scores 0..1, medians, metric_runs)."""
    return {'status': 'success', 'runs': len(perf_runs), 'scores': {'performance': perf, 'seo': seo},
            'metrics': {'lcp_ms': 2400.0, 'cls': 0.03},
            'metric_runs': {'lcp_ms': [2300.0, 2400.0, 2550.0], 'cls': [0.03, 0.03, 0.04], 'performance': perf_runs,
                           'seo': [1.0, 1.0, 0.98]}}


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


def onpage_page(page_id, url, *, owner=False):
    checks = {
        'image_format': {'status': 'ok', 'data': {'refs': [
            {'url': '/hero.webp', 'format': 'webp', 'modern': True},
            {'url': url + '-card.avif', 'format': 'avif', 'modern': True}]}},
        'url_structure': {'status': 'ok', 'data': {'urls': [{'url': url, 'pass': True, 'findings': []}]}},
        'content_quality': {'status': 'ok', 'data': {'words': 400, 'threshold': 300}},
    }
    if owner:
        checks['hardcoded'] = {'status': 'ok', 'data': {'counts': {}, 'findings': [],
                                                        'prototype_catalog': {'active': False, 'signals': []}}}
    return {'id': page_id, 'url': url, 'checks': checks}


@pytest.fixture
def seo_dir(tmp_path):
    """The vite-spa fixture reports plus stub Lighthouse results, link graph and onpage check results."""
    root = tmp_path / 'client' / 'context' / 'seo'
    shutil.copytree(FIXTURE, root)
    rows = []
    for index, path in enumerate(sorted((root / 'site_model' / 'pages').glob('*.json'))):
        page = json.loads(path.read_text())
        page['performance'] = {'mobile': stub_lab(0.9, 1.0, [0.88, 0.9, 0.91])}
        page['links'] = {**page['links'], 'in_count': 3, 'click_depth': 0 if page['url'] == '/' else 1,
                         'orphan_candidate': False}
        path.write_text(json.dumps(page))
        rows.append({'url': page['url'], 'device': 'mobile', 'measured_by': 'lighthouse', 'perf_score': 0.9,
                     'seo_score': 1.0})
        write_json(root / 'onpage' / 'pages' / (page['id'] + '.json'), onpage_page(page['id'], page['url'], owner=index == 0))
    write_json(root / 'performance' / 'pages.json', {'rows': rows})
    return root


def load_harness():
    spec = importlib.util.spec_from_file_location('harness_seo_gate', HARNESS_SEO)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_noise_band_is_the_largest_distance_from_the_median():
    assert noise_band([0.70, 0.71, 0.74]) == pytest.approx(0.03)
    assert noise_band([]) is None


def test_a_delta_inside_the_noise_bands_is_not_significant():
    assert not delta_significant(0.71, 0.74, 0.02, 0.02)
    assert delta_significant(0.71, 0.84, 0.03, 0.03)


def test_scorecard_from_fixture_and_stub_lighthouse_validates_against_the_schema(seo_dir):
    card = ScorecardBuilder(seo_dir).build(seo_dir / 'runs' / RUN_ID)
    jsonschema.validate(card, SCHEMA)
    outcome = card['outcome']
    assert card['run_id'] == RUN_ID and card['client'] == 'client' and card['pages_audited'] == 5
    assert outcome['images']['modern_share'] == 1.0 and outcome['images']['total'] == 6
    assert outcome['hardcoded'] == {'findings': 0, 'critical': 0, 'prototype_catalog_active': False, 'by_kind': {}}
    assert outcome['urls']['violations'] == 0 and outcome['urls']['urls_checked'] == 5
    assert outcome['links']['orphans'] == 0 and outcome['links']['max_click_depth'] == 1
    perf = outcome['performance']
    assert (perf['pages_total'], perf['pages_measured'], perf['runs_per_page']) == (5, 5, 3)
    assert perf['pages'][0]['before']['performance'] == 0.9 and perf['pages'][0]['noise']['performance'] == 0.02
    assert card['fix']['selected'] == 0 and card['fix']['success_rate'] is None


def test_unmeasured_blocks_are_null_not_invented(tmp_path):
    root = tmp_path / 'context' / 'seo'
    shutil.copytree(FIXTURE, root)
    card = ScorecardBuilder(root).build(root / 'runs' / RUN_ID)
    jsonschema.validate(card, SCHEMA)
    outcome = card['outcome']
    assert outcome['images']['modern_share'] is None and outcome['hardcoded']['prototype_catalog_active'] is None
    assert outcome['urls']['violations'] is None and outcome['links']['orphans'] is None
    assert outcome['performance']['pages_total'] is None
    failures = load_harness().evaluate({**card, '_mtime': time.time()}, load_harness().DEFAULTS)
    assert any(f.startswith('not measured: outcome.images') for f in failures)


def test_after_scores_compare_with_the_previous_scorecard_outside_the_noise_band(seo_dir):
    builder = ScorecardBuilder(seo_dir)
    previous = builder.build(seo_dir / 'runs' / '20261128T093000Z-00000000')
    for page in previous['outcome']['performance']['pages']:
        page['before'] = {**page['before'], 'performance': 0.70, 'seo': 0.99}
    card = builder.build(seo_dir / 'runs' / RUN_ID, previous)
    page = card['outcome']['performance']['pages'][0]
    assert card['compare_to'] == '20261128T093000Z-00000000'
    assert page['before']['performance'] == 0.70 and page['after']['performance'] == 0.9
    assert page['significant'] == ['performance']  # seo moved 0.01, inside the band; lab metrics did not move


def test_lighthouse_scores_on_a_0_to_100_scale_are_normalised(seo_dir):
    path = sorted((seo_dir / 'site_model' / 'pages').glob('*.json'))[0]
    page = json.loads(path.read_text())
    page['performance']['mobile']['scores'] = {'performance': 84, 'seo': 100}
    path.write_text(json.dumps(page))
    card = ScorecardBuilder(seo_dir).build(seo_dir / 'runs' / RUN_ID)
    scores = {p['url']: p['before'] for p in card['outcome']['performance']['pages']}
    assert scores[page['url']]['performance'] == 0.84 and scores[page['url']]['seo'] == 1.0


def test_trend_csv_gains_one_row_per_call_and_keeps_one_header(seo_dir):
    card = ScorecardBuilder(seo_dir).build(seo_dir / 'runs' / RUN_ID)
    append_trend_row(seo_dir, card)
    append_trend_row(seo_dir, {**card, 'run_id': 'second'})
    lines = (seo_dir / 'trend.csv').read_text().splitlines()
    assert lines[0] == ','.join(TREND_COLUMNS) and len(lines) == 3
    rows = list(csv.DictReader(lines))
    assert [r['run_id'] for r in rows] == [RUN_ID, 'second']
    assert rows[0]['modern_share'] == '1.0' and rows[0]['perf_median'] == '0.9' and rows[0]['pages_measured_share'] == '1.0'


def test_write_scorecard_names_the_run_folder_after_the_run_log_folder(seo_dir, tmp_path):
    log_dir = tmp_path / 'logs' / RUN_ID
    log_dir.mkdir(parents=True)
    path = write_scorecard(seo_dir, log_dir=log_dir, git_head='23de4c0', stages={'explore': 'ok', 'onpage': 'error'})
    assert path == seo_dir / 'runs' / RUN_ID / 'scorecard.json'
    card = json.loads(path.read_text())
    assert card['git_head'] == '23de4c0' and card['process']['crashes'] == 1
    assert len((seo_dir / 'trend.csv').read_text().splitlines()) == 2


def test_harness_gate_reads_a_complete_scorecard_without_not_measured_failures(seo_dir):
    path = write_scorecard(seo_dir, run_id=RUN_ID)
    harness = load_harness()
    card = harness.latest_scorecard(seo_dir.parent.parent)
    assert card['path'] == 'context/seo/runs/' + RUN_ID + '/scorecard.json'
    failures = harness.evaluate(card, harness.DEFAULTS)
    assert not [f for f in failures if 'not measured' in f], failures
    assert failures == []  # the stub run meets every default threshold (perf 0.9 - noise 0.02 >= 0.80)
    assert harness.validate(seo_dir.parent.parent)['outcome'] == 'passed'
    assert path.is_file()


def test_the_harness_copy_of_the_schema_matches_the_engine_schema():
    for platform in ('shopify', 'wordpress'):
        copy = TESTS.parents[2] / 'boilerplate' / (platform + '-boilerplate') / '.agents' / 'harness' / 'schemas'
        assert json.loads((copy / 'seo-scorecard.schema.json').read_text()) == SCHEMA
