"""WordPress: sitemap and robots.txt are served by WordPress core and the agency `modules/seo` module
(sitemapEnabled() reads agency.config.json settings.seo.enable_sitemap, robots_txt filter), so the agent never writes
a static sitemap.xml / robots.txt there. The only change is turning the module setting back on.

wordpress_sitemap_setting_change(root) -> a code change of agency.config.json, or None when the sitemap is enabled.
"""

from __future__ import annotations

import json

from seo_agents.seo_optimization.change_proposals.platform_bindings.source_edits import (binding_change, read_source,
                                                                                       replace_line_code)
from seo_agents.seo_optimization.technical_seo_checks import client_source

CONFIG_FILE = 'agency.config.json'


def sitemap_setting(root):
    """settings.seo.enable_sitemap from agency.config.json (True when absent: the module defaults to on)."""
    text = read_source(root, client_source.wordpress_layout(root).get('config') or CONFIG_FILE) if root else None
    try:
        config = json.loads(text) if text else {}
    except ValueError:
        return True
    seo = ((config.get('settings') or {}).get('seo') or config.get('seo') or {}) if isinstance(config, dict) else {}
    return seo.get('enable_sitemap', True) is not False


def wordpress_sitemap_setting_change(root):
    if not root or sitemap_setting(root):
        return None
    code = replace_line_code(root, CONFIG_FILE, r'("enable_sitemap"\s*:\s*)false', r'\1true')
    return binding_change(None, 'site', 'site.sitemap_xml', CONFIG_FILE, code, op='replace_snippet', current=False,
                          value=True, change_id_='chg_wp_enable_sitemap', scope='platform', requirement='other',
                          rationale='Turn the modules/seo sitemap back on (settings.seo.enable_sitemap): WordPress then '
                                    'serves /wp-sitemap.xml from the live posts, products and pages.')
