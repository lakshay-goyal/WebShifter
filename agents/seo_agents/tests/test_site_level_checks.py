import json
import shutil
from pathlib import Path

from seo_agents.seo_fix.change_schema import validate_change
from seo_agents.seo_reporting.site_level_checks import run_site_level_checks

CLIENT = Path(__file__).parent / 'fixtures' / 'hydrogen_client'


def test_hydrogen_run_writes_every_output(tmp_path):
    root = tmp_path / 'client'
    shutil.copytree(CLIENT, root)
    pages = [{'url': '/', 'template': '/', 'instance_status': 'static'},
             {'url': '/products/:handle', 'template': '/products/:handle', 'instance_status': 'template'}]
    summary = run_site_level_checks(root, pages, tmp_path / 'out')
    assert summary['platform'] == 'shopify-hydrogen' and summary['changes'] > 0
    out = tmp_path / 'out'
    for rel in ('performance/pages.csv', 'performance/summary.md', 'performance/bundles.json',
                'internal-links/plan.json', 'admin-migration/redirects.json', 'site-checks/findings.json'):
        assert (out / rel).is_file(), rel
    changes = json.loads((out / 'site-checks/changes.json').read_text())['changes']
    assert all(not validate_change(c) for c in changes)
    assert len(list(root.rglob('*'))) == len(list(CLIENT.rglob('*')))  # nothing written into the client
