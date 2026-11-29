import gzip
import json

from seo_agents.codebase_exploration.build_stats.react_router_bundle_stats import route_bundle_stats, write_bundle_stats


def test_per_route_gzip_totals(tmp_path):
    assets = tmp_path / 'dist' / 'client' / 'assets'
    assets.mkdir(parents=True)
    files = {'entry.js': b'e' * 1000, 'shared.js': b'abc' * 2000, 'root.js': b'r' * 500, 'home.js': bytes(range(256)) * 4,
             'ds.js': b'd' * 100}
    for name, data in files.items():
        (assets / name).write_bytes(data)
    manifest = {'entry': {'module': '/assets/entry.js', 'imports': ['/assets/shared.js']},
                'routes': {'root': {'module': '/assets/root.js', 'imports': ['/assets/shared.js']},
                           'routes/home': {'module': '/assets/home.js', 'imports': [], 'path': ''},
                           'routes/design-system': {'module': '/assets/ds.js', 'imports': [], 'path': 'design-system'}}}
    (assets / 'manifest-x.js').write_text('window.__reactRouterManifest=' + json.dumps(manifest) + ';')
    gz = {n: len(gzip.compress(d, compresslevel=9)) for n, d in files.items()}
    base = gz['entry.js'] + gz['shared.js'] + gz['root.js']
    stats = route_bundle_stats(tmp_path, budget_bytes=base + gz['ds.js'] + 1)
    by_id = {r['id']: r for r in stats['routes']}
    assert by_id['routes/home']['gzip_bytes'] == base + gz['home.js']
    assert by_id['routes/design-system']['gzip_bytes'] == base + gz['ds.js']
    assert by_id['routes/design-system']['report_only'] and not by_id['routes/home']['report_only']
    assert by_id['routes/design-system']['status'] == 'pass'
    assert write_bundle_stats(tmp_path / 'out', stats).name == 'bundles.json'


def test_not_built(tmp_path):
    assert route_bundle_stats(tmp_path)['status'] == 'not-built'
