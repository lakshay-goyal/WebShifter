import shutil
import socket
import subprocess

import pytest

from seo_agents.seo_optimization.internal_linking.internal_link_graph_planner import InternalLinkGraphPlanner
from seo_agents.seo_optimization.technical_seo_checks import product_lifecycle_check as lifecycle


@pytest.fixture
def no_network(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError('network connection attempted: ' + repr(args))
    monkeypatch.setattr(socket.socket, 'connect', refuse)
    monkeypatch.setattr(socket, 'create_connection', refuse)


def test_generated_scripts_are_valid_and_never_run(tmp_path, no_network):
    result = lifecycle.check([{'url': '/products/a', 'http': {'status': 404}}],
                             [{'url': '/products/a', 'http': {'status': 200},
                               'primary_collection': '/collections/c'}])
    paths = lifecycle.write(tmp_path, result)
    for platform, folder in (('shopify-hydrogen', 's'), ('wordpress', 'w')):
        links = InternalLinkGraphPlanner(platform=platform, max_new_per_page=5)
        links.write(tmp_path / folder, links.plan([{'url': '/', 'links': {'out': []}}]))
    for script in (paths['shopify_script'], tmp_path / 's/admin-migration/scripts/shopify-menus.mjs'):
        text = script.read_text()
        assert '../redirects.json' in text or '../internal-links.json' in text
        if shutil.which('node'):
            assert subprocess.run(['node', '--check', str(script)], capture_output=True).returncode == 0
    for script in (paths['wp_script'], tmp_path / 'w/admin-migration/scripts/wp-menus.sh'):
        assert subprocess.run(['bash', '-n', str(script)], capture_output=True).returncode == 0
    assert '"executed": false' in paths['redirects'].read_text()
