"""Choose the one primary site of a (mono)repository: the storefront or theme a visitor sees.

Order of evidence: the `--site-root` flag, the harness manifest (`context/bootstrap.json` selected_surfaces),
`agency.config.json` / WordPress theme layout, then a score over the candidate roots. Embedded admin apps,
extensions and shared packages are excluded outright; every other root stays listed as secondary.

    select_primary_site(files, paths, sites, *, site_root=None) -> {root, reason, evidence, excluded, secondary,
                                                                    scores, runtime_root}
    score_site_root(files, paths, root, deps) -> int
"""

from __future__ import annotations

import json
import posixpath
import re

HARNESS_MANIFESTS = ('context/bootstrap.json', 'context/project.json', 'agency.config.json', 'package.json')
ADMIN_APP_DEPS = {'@shopify/shopify-app-react-router', '@shopify/shopify-app-remix', '@shopify/app-bridge-react'}
EXCLUDED_ROOT = re.compile(r'(?:^|/)(?:extensions|mobile|agent-service)(?:/|$)|^packages/')
WORDPRESS_DEPS = {'roots/wordpress', 'johnpbloch/wordpress', 'wordpress'}
DOCS_FRAMEWORKS = {'docusaurus', 'vitepress', 'static-html'}
DOCS_ROOT = re.compile(r'(?:^|/)(?:docs?|documentation|storybook|examples?|playground)(?:/|$)')
SURFACE_HINT = re.compile(r'responsive web|storefront|\bsite\b', re.I)


def _json(text):
    try:
        document = json.loads(text or '')
    except (TypeError, ValueError):
        return {}
    return document if isinstance(document, dict) else {}


def _package_deps(files, root):
    """Dependency names of `<root>/package.json` and `<root>/composer.json`."""
    deps = set()
    for manifest, sections in (('package.json', ('dependencies', 'devDependencies', 'peerDependencies')),
                               ('composer.json', ('require', 'require-dev'))):
        document = _json(files.get(posixpath.join(root, manifest) if root else manifest))
        for section in sections:
            deps |= set(document.get(section) or {})
    return {d.lower() for d in deps}


def _declared_surface(text):
    """'apps/storefront (responsive web)' -> 'apps/storefront': the first selected surface that is the website."""
    surfaces = _json(text).get('selected_surfaces') or []
    surfaces = [s for s in surfaces if isinstance(s, str)]
    for surface in sorted(surfaces, key=lambda s: not SURFACE_HINT.search(s)):
        if SURFACE_HINT.search(surface):
            return surface.split('(')[0].strip().strip('/')
    return None


def _under(paths, root):
    prefix = root + '/' if root else ''
    return [p[len(prefix):] for p in paths if p.startswith(prefix)]


def _wordpress_theme_roots(files, paths):
    """Directories that are WordPress themes: style.css with `Theme Name:` or theme.json next to templates/*.html."""
    roots = set()
    for path in paths:
        name = posixpath.basename(path)
        directory = posixpath.dirname(path)
        if re.search(r'(?:^|/)(?:web/wp|wp-includes|wp-admin|node_modules)/', path):
            continue
        if name == 'style.css' and re.search(r'(?i)Theme Name\s*:', files.get(path) or ''):
            roots.add(directory)
        elif name == 'theme.json' and any(p.startswith(posixpath.join(directory, 'templates') + '/') and p.endswith('.html')
                                          for p in paths):
            roots.add(directory)
    return roots


def _wordpress_runtime_root(files, paths):
    """The Bedrock / WordPress install root: a composer.json requiring WordPress, else a wp-config.php directory."""
    for path in sorted(paths, key=lambda p: (p.count('/'), p)):
        if posixpath.basename(path) == 'composer.json' and _package_deps(files, posixpath.dirname(path)) & WORDPRESS_DEPS:
            return posixpath.dirname(path)
    for path in sorted(paths, key=lambda p: (p.count('/'), p)):
        if posixpath.basename(path) == 'wp-config.php' and '/wp/' not in '/' + path:
            directory = posixpath.dirname(path)
            return posixpath.dirname(directory) if posixpath.basename(directory) == 'web' else directory
    return None


def score_site_root(files, paths, root, deps=None):
    """Points for 'this root is the public website' (B2 table)."""
    deps = _package_deps(files, root) if deps is None else deps
    sub = _under(paths, root)
    score = 0
    if '@shopify/hydrogen' in deps:
        score += 6
    if any(re.match(r'react-router\.config\.[cm]?[jt]s$', p) for p in sub) and \
            any(p == 'app/routes.ts' or p.startswith('app/routes/') for p in sub):
        score += 3
    if any(re.match(r'server\.[jt]s$', p) for p in sub):
        score += 1
    templates = [p for p in sub if re.match(r'templates/[^/]+\.html$', p)]
    if 'theme.json' in sub and templates:
        prefix = root + '/' if root else ''
        with_content = [t for t in templates if prefix + t in files]
        if not with_content or any('<!-- wp:' in files[prefix + t] or '<!--wp:' in files[prefix + t] for t in with_content):
            score += 6
    if re.search(r'(?i)Theme Name\s*:', files.get(posixpath.join(root, 'style.css') if root else 'style.css') or ''):
        score += 3
    if deps & WORDPRESS_DEPS:
        score += 2
    return score


def _exclusion(files, paths, root, deps):
    if deps & ADMIN_APP_DEPS or (posixpath.join(root, 'shopify.app.toml') if root else 'shopify.app.toml') in paths:
        return 'embedded-admin-app'
    if EXCLUDED_ROOT.search(root):
        return 'extension-or-package'
    return None


def select_primary_site(files, paths, sites, *, site_root=None):
    """The primary site root and why; non-primary roots are `secondary` (kept) or `excluded` (with a reason)."""
    paths = list(paths)
    path_set = set(paths)
    theme_roots = _wordpress_theme_roots(files, paths)
    runtime_root = _wordpress_runtime_root(files, paths) if theme_roots else None
    candidates = {s.get('root') or '' for s in sites or []} | theme_roots
    excluded, scored = [], []
    for root in sorted(candidates):
        deps = _package_deps(files, root)
        reason = _exclusion(files, path_set, root, deps)
        if reason:
            excluded.append({'root': root, 'reason': reason})
            continue
        scored.append((score_site_root(files, paths, root, deps), root))
    site_scores = {s.get('root') or '': (s.get('primary'), s.get('score') or 0) for s in sites or []}

    def secondary_kind(root):  # docs / storybook / example sites lose ties against the product site
        framework = site_scores.get(root, (None, 0))[0]
        return int(framework in DOCS_FRAMEWORKS or bool(DOCS_ROOT.search(root)))
    scored.sort(key=lambda item: (-item[0], secondary_kind(item[1]), -site_scores.get(item[1], (None, 0))[1],
                                  item[1].count('/') if item[1] else -1, item[1]))
    result = {'root': None, 'reason': None, 'evidence': [], 'excluded': excluded, 'scores': scored[:5],
              'runtime_root': runtime_root}
    declared = _declared_surface(files.get('context/bootstrap.json'))
    if site_root is not None:
        chosen = str(site_root).strip('/')
        result.update(root=chosen, reason='flag --site-root', evidence=['--site-root ' + (chosen or '.')])
        result['excluded'] = [e for e in excluded if e['root'] != chosen]
    elif declared and (declared in candidates or any(p.startswith(declared + '/') for p in paths)):
        result.update(root=declared, reason='context/bootstrap.json selected_surfaces',
                      evidence=['context/bootstrap.json: ' + declared])
        result['excluded'] = [e for e in excluded if e['root'] != declared]
    elif theme_roots and 'agency.config.json' in files and any(r in theme_roots for _, r in scored[:1]):
        result.update(root=scored[0][1], reason='agency.config.json + WordPress theme layout',
                      evidence=['agency.config.json', posixpath.join(scored[0][1], 'theme.json')])
    elif scored and scored[0][0] > 0:
        result.update(root=scored[0][1], reason='score', evidence=[f'score {scored[0][0]}'])
    elif scored:
        result.update(root=scored[0][1], reason='only-candidate' if len(scored) == 1 else 'shallowest-candidate')
    excluded_roots = {e['root'] for e in result['excluded']}
    result['secondary'] = [r for _, r in scored if r != result['root'] and r not in excluded_roots]
    return result
