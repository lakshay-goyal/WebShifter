import json
from pathlib import Path

from seo_agents.shared.config.performance_budgets import (budgets_for_repo, budgets_from_lighthouserc,
                                                          lighthouserc_path_for)

CLIENT_RC = Path(__file__).parent / 'fixtures' / 'hydrogen_client' / 'packages' / 'verify' / 'lighthouserc.json'


def test_budgets_from_client_lighthouserc():
    parsed = budgets_from_lighthouserc(CLIENT_RC)
    assert parsed['mobile']['cls'] == 0.05
    assert parsed['mobile']['script_bytes'] == 174080
    assert parsed['mobile']['stylesheet_bytes'] == 51200
    assert parsed['mobile']['lcp_ms'] == 2500 and parsed['mobile']['tbt_ms'] == 200
    assert 'image_bytes' not in parsed['mobile']          # the image cap is home-only
    [home] = parsed['per_url']
    assert home['budgets'] == {'image_bytes': 1048576}
    assert 'categories' not in json.dumps(parsed)


def test_budgets_for_repo_merges_over_defaults(tmp_path):
    (tmp_path / 'packages' / 'verify').mkdir(parents=True)
    (tmp_path / 'packages' / 'verify' / 'lighthouserc.json').write_text(CLIENT_RC.read_text())
    budgets, per_url, source = budgets_for_repo(tmp_path, setting='auto')
    assert budgets['mobile']['cls'] == 0.05 and budgets['desktop']['script_bytes'] == 174080
    assert budgets['mobile']['font_bytes'] == 150_000  # default kept
    assert per_url and source.startswith('lighthouserc.json')
    assert lighthouserc_path_for(tmp_path, setting='none') is None
    _, _, fallback = budgets_for_repo(tmp_path / 'nothing', setting='auto')
    assert fallback.startswith('defaults')


def test_unreadable_file_gives_empty(tmp_path):
    bad = tmp_path / 'lighthouserc.json'
    bad.write_text('{nope')
    assert budgets_from_lighthouserc(bad) == {}
