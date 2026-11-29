"""Which kind of stack a client is, from a page context (`fingerprint`, `framework`, `repo_root`).

    client_stack(ctx) -> 'shopify-hydrogen' | 'shopify' | 'wordpress' | 'cms' | None
        None means a static / non-CMS stack: literal files and literal JSON-LD are its source of truth. Every other
        value is CMS-backed: content lives in the admin, so the agent binds templates instead of writing literals.
"""

from __future__ import annotations

from seo_agents.seo_optimization.change_proposals import change_record_v2
from seo_agents.seo_optimization.technical_seo_checks import client_source

OTHER_CMS_PRIMARIES = frozenset({'ghost-theme', 'drupal', 'magento'})


def fingerprint_text(ctx):
    ctx = ctx or {}
    fingerprint = ctx.get('fingerprint') if isinstance(ctx.get('fingerprint'), dict) else {}
    return ' '.join(str(fingerprint.get(k) or '') for k in ('primary', 'family', 'name')) + ' ' + str(ctx.get('framework') or '')


def client_stack(ctx):
    ctx = ctx or {}
    text = fingerprint_text(ctx)
    root = ctx.get('repo_root')
    detected = client_source.detect_platform(root) if root else None
    if 'hydrogen' in text.lower() or detected == 'shopify-hydrogen':
        return 'shopify-hydrogen'
    platform = change_record_v2.client_platform(ctx) or detected
    if platform in ('shopify', 'wordpress'):
        return platform
    if any(p in text.split() for p in OTHER_CMS_PRIMARIES):
        return 'cms'
    return None
