"""Which files a snapshot may capture, and in which order: .gitignore, default excludes, primary site first.

    list_candidate_files(root)     (paths, method): `git ls-files -co --exclude-standard` in a work tree, else a
                                   walk that honours every .gitignore and .git/info/exclude ('pathspec' method)
    DEFAULT_EXCLUDES               gitwildmatch patterns never worth a source budget (harness context, WordPress core,
                                   build output, minified bundles); `--include PATTERN` re-includes one
    load_exclude_overrides(root, extra_excludes, include)   the effective exclude list (+ context/seo/config.json)
    ExcludeRules                   compiled gitwildmatch rules; reason(path, is_dir) -> pattern or None
    order_for_capture(paths, primary_root, workspace_roots, extra_roots)   tiered capture order

Matching follows gitignore semantics (last match wins, `!` negates, trailing `/` = directory only, a pattern with
an inner `/` is anchored to the .gitignore's directory, `**` spans directories). Implemented here so the
snapshot needs no extra dependency.
"""

from __future__ import annotations

import json
import os
import posixpath
import re
import subprocess
from functools import lru_cache
from pathlib import Path

DEFAULT_EXCLUDES = (
    # harness and documentation trees: research crawls, vaults, docs and examples are not the site
    # (anchored at the repository root: `src/context/` is a normal React folder)
    '/context/', '/*-vault/', '/docs/', '/examples/', '/seo_reports/',
    # dependencies and build output at any depth
    '**/node_modules/', '**/dist/', '**/build/', '**/.turbo/', '**/vendor/',
    # WordPress core and runtime (classic and Bedrock layouts)
    '**/web/wp/', '**/wp-admin/', '**/wp-includes/', '**/wp-content/uploads/', '**/web/app/uploads/',
    # third-party plugins (WooCommerce etc.): read only by the WordPress route adapter when it needs them
    '**/web/app/plugins/',
    # minified bundles and source maps
    '**/*.min.js', '**/*.map',
)

SEO_CONFIG = 'context/seo/config.json'


@lru_cache(maxsize=4096)
def _translate(pattern):
    """gitwildmatch body (no leading '!', no trailing '/') -> regex over a path relative to the rule's base."""
    anchored = '/' in pattern.rstrip('/')
    pattern = pattern.lstrip('/')
    out, i = [], 0
    while i < len(pattern):
        if pattern.startswith('**/', i):
            out.append('(?:.*/)?')
            i += 3
        elif pattern.startswith('/**', i) and i + 3 == len(pattern):
            out.append('/.*')
            i += 3
        elif pattern.startswith('**', i):
            out.append('.*')
            i += 2
        elif pattern[i] == '*':
            out.append('[^/]*')
            i += 1
        elif pattern[i] == '?':
            out.append('[^/]')
            i += 1
        elif pattern[i] == '[':
            end = pattern.find(']', i + 2)
            if end == -1:
                out.append(re.escape('['))
                i += 1
            else:
                body = pattern[i + 1:end].replace('\\', '\\\\')
                out.append('[' + ('^' + body[1:] if body.startswith('!') else body) + ']')
                i = end + 1
        elif pattern[i] == '\\' and i + 1 < len(pattern):
            out.append(re.escape(pattern[i + 1]))
            i += 2
        else:
            out.append(re.escape(pattern[i]))
            i += 1
    return re.compile(('' if anchored else '(?:.*/)?') + ''.join(out) + r'\Z')


class ExcludeRules:
    """Ordered gitwildmatch rules [(base, raw pattern)]; the last matching rule decides (gitignore semantics)."""

    def __init__(self, rules=()):
        self.rules = []
        for base, raw in rules:
            self.add(raw, base)

    def add(self, raw, base=''):
        line = raw.rstrip('\n').rstrip()
        if not line or line.startswith('#'):
            return
        negate = line.startswith('!')
        body = line[1:] if negate else line
        if body.startswith('\\'):
            body = body[1:]
        dir_only = body.endswith('/')
        body = body.rstrip('/')
        if not body:
            return
        self.rules.append((base.strip('/'), _translate(body), negate, dir_only, line.lstrip('/')))

    def __bool__(self):
        return bool(self.rules)

    def reason(self, path, is_dir=False):
        """The pattern that excludes `path` itself (not its ancestors), or None."""
        verdict = None
        for base, regex, negate, dir_only, raw in self.rules:
            if dir_only and not is_dir:
                continue
            if base:
                if not path.startswith(base + '/'):
                    continue
                relative = path[len(base) + 1:]
            else:
                relative = path
            if regex.match(relative):
                verdict = None if negate else raw
        return verdict

    def excluding_ancestor(self, path):
        """(directory, pattern) for the shallowest excluded ancestor directory of `path`, else (path, pattern) when
        the file itself is excluded, else None."""
        parts = path.split('/')
        for depth in range(1, len(parts)):
            directory = '/'.join(parts[:depth])
            pattern = self.reason(directory, is_dir=True)
            if pattern:
                return directory, pattern
        pattern = self.reason(path)
        return (path, pattern) if pattern else None


def _read_lines(path):
    try:
        return path.read_text(errors='replace').splitlines()
    except OSError:
        return []


def _gitignore_rules(root):
    """Root .gitignore and .git/info/exclude; nested .gitignore files are added during the walk."""
    rules = ExcludeRules()
    for line in _read_lines(root / '.git' / 'info' / 'exclude'):
        rules.add(line)
    for line in _read_lines(root / '.gitignore'):
        rules.add(line)
    return rules


def list_candidate_files(root, *, use_gitignore=True, prune=None, ignored_subtrees=None):
    """(paths, method): repository-relative POSIX paths that are tracked or untracked-but-not-ignored.

    prune(relative_dir, name) -> truthy skips a directory during the fallback walk (default excludes, SKIP_DIRS),
    so WordPress core or node_modules are never enumerated. ignored_subtrees, when a list, receives the
    directories .gitignore removed (shallowest only)."""
    root = Path(root)
    if use_gitignore and (root / '.git').exists():
        try:
            out = subprocess.run(['git', '-C', str(root), 'ls-files', '-co', '--exclude-standard', '-z'],
                                 capture_output=True, timeout=60)
        except (OSError, subprocess.SubprocessError):
            out = None
        if out is not None and out.returncode == 0:
            paths = sorted({p for p in out.stdout.decode('utf-8', 'replace').split('\0') if p})
            if ignored_subtrees is not None:
                ignored_subtrees.extend(_git_ignored_directories(root))
            return paths, 'git'
    rules = _gitignore_rules(root) if use_gitignore else ExcludeRules()
    paths = []
    for directory, dirs, names in os.walk(root, followlinks=False):
        rel = Path(directory).relative_to(root).as_posix()
        rel = '' if rel == '.' else rel
        if use_gitignore and '.gitignore' in names and rel:
            for line in _read_lines(Path(directory) / '.gitignore'):
                rules.add(line, rel)
        kept = []
        for name in sorted(dirs):
            child = posixpath.join(rel, name) if rel else name
            if name == '.git':
                continue
            if prune and prune(child, name):
                continue
            if rules and rules.reason(child, is_dir=True):
                if ignored_subtrees is not None:
                    ignored_subtrees.append(child)
                continue
            kept.append(name)
        dirs[:] = kept
        for name in names:
            child = posixpath.join(rel, name) if rel else name
            if not (rules and rules.reason(child)):
                paths.append(child)
    return sorted(paths), 'pathspec'


def _git_ignored_directories(root, limit=500):
    """Shallowest ignored directories (`git ls-files -oi --directory`), for honest subtree inventory rows."""
    try:
        out = subprocess.run(['git', '-C', str(root), 'ls-files', '-o', '-i', '--exclude-standard', '--directory', '-z'],
                             capture_output=True, timeout=60)
    except (OSError, subprocess.SubprocessError):
        return []
    if out.returncode != 0:
        return []
    found = [p.rstrip('/') for p in out.stdout.decode('utf-8', 'replace').split('\0') if p.endswith('/')]
    return sorted(found)[:limit]


def _seo_config(root):
    try:
        document = json.loads((Path(root) / SEO_CONFIG).read_text())
    except (OSError, ValueError):
        return {}
    return document if isinstance(document, dict) else {}


def load_exclude_overrides(root, extra_excludes=(), include=()):
    """ExcludeRules = DEFAULT_EXCLUDES - include + extra_excludes (+ `exclude` / `include` of context/seo/config.json).

    `include` re-includes a default exclude: either the exact default pattern (`context/`) or any path under it
    (`context/data/` keeps excluding the rest of context/)."""
    config = _seo_config(root)
    extra = list(extra_excludes or ()) + [p for p in config.get('exclude') or [] if isinstance(p, str)]
    include = [p for p in list(include or ()) + [p for p in config.get('include') or [] if isinstance(p, str)] if p]
    included_defaults = {p.strip('/') for p in include}
    rules = ExcludeRules()
    for pattern in DEFAULT_EXCLUDES:
        if pattern.strip('/') in included_defaults:
            continue
        rules.add(pattern)
    for pattern in extra:
        rules.add(pattern)
    for pattern in include:
        if pattern.strip('/') in {d.strip('/') for d in DEFAULT_EXCLUDES}:
            continue
        # gitignore cannot re-include below an excluded directory, so open each ancestor and exclude its other
        # children: !/context/  /context/*  !/context/data/
        clean = pattern.strip('/')
        parts = clean.split('/')
        for depth in range(1, len(parts)):
            prefix = '/'.join(parts[:depth])
            rules.add('!/' + prefix + '/')
            rules.add('/' + prefix + '/*')
        rules.add('!/' + clean + ('/' if pattern.endswith('/') else ''))
    return rules


def _component_key(name, is_dir, walk_order):
    if is_dir:
        return (1,) + tuple(walk_order(name))
    return (0, 'configuration' not in _roles(name), name)


def _roles(name):
    from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.repository_snapshot import file_roles_of_path
    return file_roles_of_path(name)


def _walk_key(path, walk_order):
    """Sort key reproducing a top-down os.walk: a directory's files (configuration first) before its sub-directories,
    sub-directories in `walk_order` (source dirs first, asset dirs last)."""
    parts = path.split('/')
    return tuple(_component_key(part, index < len(parts) - 1, walk_order) for index, part in enumerate(parts))


def order_for_capture(paths, primary_root, workspace_roots=(), extra_roots=(), walk_order=None):
    """Tier 0: the primary site; 1: workspace packages it depends on; 2: extra roots (WordPress modules/themes);
    3: everything else. Within a tier, the order of a top-down walk."""
    walk_order = walk_order or (lambda name: (1, name))
    primary_root = (primary_root or '').strip('/')
    workspace_roots = tuple(r.strip('/') + '/' for r in workspace_roots if r)
    extra_roots = tuple(r.strip('/') + '/' for r in extra_roots if r)

    def tier(path):
        if primary_root and path.startswith(primary_root + '/'):
            return 0
        if workspace_roots and path.startswith(workspace_roots):
            return 1
        if extra_roots and path.startswith(extra_roots):
            return 2
        return 3
    return sorted(paths, key=lambda p: (tier(p), _walk_key(p, walk_order)))


def workspace_dependency_roots(files, primary_root):
    """Roots of workspace packages that `<primary_root>/package.json` depends on through `workspace:*`."""
    manifest = posixpath.join(primary_root, 'package.json') if primary_root else 'package.json'
    try:
        document = json.loads(files.get(manifest) or '{}')
    except ValueError:
        return []
    if not isinstance(document, dict):
        return []
    wanted = {name for section in ('dependencies', 'devDependencies', 'peerDependencies')
              for name, version in (document.get(section) or {}).items()
              if isinstance(version, str) and version.startswith('workspace:')}
    roots = []
    for path, text in files.items():
        if posixpath.basename(path) != 'package.json' or path == manifest:
            continue
        try:
            name = (json.loads(text) or {}).get('name')
        except (ValueError, AttributeError):
            continue
        if name in wanted:
            roots.append(posixpath.dirname(path))
    return sorted(roots)
