"""Capture a bounded, read-only source snapshot of the checkout, shared by every exploration step."""

import hashlib
import json
import re
import posixpath
import codecs
import stat
from collections import Counter
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path, PurePosixPath

from seo_agents.codebase_exploration.source_code_analysis.page_content.asset_probe import probe_asset
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.candidate_file_listing import (
    _seo_config, list_candidate_files, load_exclude_overrides, order_for_capture, workspace_dependency_roots)
from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.snapshot_path_filters import AGENT_OUTPUT_DIRS, SKIP_DIRS

MAX_FILES = 2000          # source/text files loaded; binary assets have their own budget below
MAX_ASSETS = 5000
MAX_FILE_BYTES = 500_000
MAX_SOURCE_BYTES = 20_000_000
ASSET_EXTS = {'.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.avif', '.ico',
              '.mp4', '.webm', '.mp3', '.wav', '.pdf', '.woff', '.woff2'}
SECRET_EXTS = {'.pem', '.key', '.p12', '.pfx', '.sqlite', '.db'}
SKIP_NAMES = {'credentials', 'credentials.json', 'secrets.json', 'secrets.yaml',
              'id_rsa', 'id_ed25519'}
HIDDEN_DIRS = {'.well-known', '.vitepress', '.vuepress', '.config'}
HIDDEN_FILES = {'.htaccess', '.eleventy.js', '.eleventy.cjs', '.eleventy.json', '.nvmrc', '.node-version', '.tool-versions',
                '.python-version', '.ruby-version'}
# Env files are read only to learn the site's public origin: every value is redacted except URL-shaped
# values of non-secret keys (SITE_URL=https://example.com). Never stored verbatim.
ENV_FILES = {'.env', '.env.production', '.env.example', '.env.sample'}
SECRET_KEY = re.compile(r'(?i)SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|API_?KEY|ACCESS_?KEY|CREDENTIAL|AUTH|SESSION|SALT|DSN|DATABASE|_KEY$')
# Generated/build output and caches: never source, and indexing them misattributes edits.
GENERATED_DIRS = {'out', '_site', '.next', '.nuxt', '.output', '.svelte-kit', '.astro', '.vercel', '.netlify', 'coverage',
                  'storybook-static', '.turbo', '.cache', '.parcel-cache', '.docusaurus', '.expo', 'resources/_gen'}
# Walk these first so an asset-heavy public/ can never starve the source budget.
SOURCE_DIRS = ('src', 'app', 'pages', 'components', 'layouts', 'layout', 'templates', 'template-parts', 'content', 'routes',
               'sections', 'snippets', 'blocks', 'theme', 'themes', 'views', 'resources', 'lib', 'config', 'data', 'locales',
               '_layouts', '_includes', '_posts', '_data', 'archetypes', 'i18n')
DOC_NAME = re.compile(r'^(?:README|CHANGELOG|CHANGES|HISTORY|CONTRIBUTING|CODE_OF_CONDUCT|LICEN[CS]E|SECURITY|AUTHORS|NOTICE)(?:\.[\w.]+)?$', re.I)
DOCS_SITE_CONFIG_FILE = re.compile(r'(?:^|/)(?:docusaurus\.config\.[cm]?[jt]s|mkdocs\.ya?ml|\.vitepress/config\.[cm]?[jt]s|book\.toml|'
                                   r'docs/(?:_config\.ya?ml|\.vuepress/)|antora\.yml)$')
MANIFESTS = ('routes-manifest.json', 'prerender-manifest.json',
             'server/app-paths-manifest.json', 'server/pages-manifest.json')


def file_roles(path):
    """Candidate contribution, never a claim that a file has been understood (a new list on every call)."""
    return list(file_roles_of_path(path))


@lru_cache(maxsize=65536)
def file_roles_of_path(path):
    """The roles of a repository-relative path as a tuple, computed once per path (every signal profile asks
    for the same paths' roles)."""
    return tuple(_classify_file_roles(path))


def _classify_file_roles(path):
    p = PurePosixPath(path.lower())
    name, parts = p.name, set(p.parts)
    roles = []
    if name == 'package.json' or 'config' in name or name in {'composer.json', 'pyproject.toml', '.htaccess'}:
        roles.append('configuration')
    if any(word in name for word in ('route', 'sitemap', 'manifest')) or parts & {'pages', 'routes', 'app'}:
        roles.append('routing')
    if any(word in name for word in ('layout', 'header', 'footer', 'navbar')):
        roles.append('layout')
    if any(word in name for word in ('metadata', 'seo', 'head.', 'robots', 'redirect', 'middleware')):
        roles.append('metadata-policy')
    if parts & {'locales', 'i18n', 'translations', 'lang'}:
        roles.append('localization')
    if p.suffix in {'.md', '.mdx', '.json', '.yaml', '.yml', '.csv'} or parts & {'content', 'data', 'posts', 'collections'}:
        roles.append('content-data')
    if p.suffix in {'.html', '.htm', '.vue', '.svelte', '.astro', '.tsx', '.jsx', '.twig', '.liquid', '.php', '.erb', '.ejs', '.hbs'}:
        roles.append('template')
    if parts & {'test', 'tests', 'fixtures', '__tests__'} or '.test.' in name or '.spec.' in name:
        roles.append('tests-fixtures')
    if DOC_NAME.match(PurePosixPath(path).name) or str(p).startswith('.github/'):
        roles.append('doc')  # repository documentation: never served, never page content or keywords
    if p.suffix in ASSET_EXTS:
        roles.append('asset')
    return roles or ['implementation']


VOLATILE_FIELDS = {'mtime_ns'}


def content_identity(payload):
    """Identity of the captured content only: timestamps are excluded so a fresh clone
    of the same commit yields the same hash and checkpoint resume can match."""
    stable = {key: payload[key] for key in ('files', 'assets', 'limitations', 'coverage')}
    stable['inventory'] = [{k: v for k, v in row.items() if k not in VOLATILE_FIELDS} for row in payload['inventory']]
    return hashlib.sha256(json.dumps(stable, sort_keys=True).encode()).hexdigest()


def secret_name(name):
    name = name.lower()
    return (name in SKIP_NAMES or name in {'.npmrc', '.pypirc', '.netrc'}
            or name.startswith(('.env', 'credentials.', 'secrets.', 'service-account', 'id_rsa', 'id_ed25519'))
            or PurePosixPath(name).suffix in SECRET_EXTS)


def redact_env(text):
    """KEY=value lines -> KEY=<redacted>, except public URL values of non-secret keys (host hints for the manifest)."""
    out = []
    for line in text.splitlines()[:400]:
        match = re.match(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$', line)
        if not match:
            continue
        key, value = match.group(1), match.group(2).strip().strip('"\'')
        url = re.fullmatch(r'https?://([A-Za-z0-9.\-]+(?::\d+)?)(/[\w\-./]*)?', value)
        if url and not SECRET_KEY.search(key) and '@' not in value:
            out.append(f'{key}={value}')
        else:
            out.append(f'{key}=<redacted>')
    return '\n'.join(out) + ('\n' if out else '')


def _excluded_dir_reason(path, name, relative_dir, at_root, hugo_site):
    """Why a directory is pruned from the walk, or None to descend into it."""
    return ('agent-output' if relative_dir in AGENT_OUTPUT_DIRS
            else 'symlink' if path.is_symlink() else 'credential-or-secret' if secret_name(name)
            else 'dependencies-or-generated' if name in SKIP_DIRS | {'vendor', 'seo_reports'}
            else 'build-output' if name in GENERATED_DIRS or relative_dir in GENERATED_DIRS
            else 'hugo-build-output' if at_root and name == 'public' and hugo_site
            else 'hidden-directory-outside-declared-scope' if name.startswith('.') and name not in HIDDEN_DIRS else None)


def _limitations_coverage_and_doc_files(inventory, files, walk_errors, totals, limits):
    """(limitations, coverage, doc_files) for a finished walk; also tags docs/ files with the 'doc' role."""
    total, source_reads, asset_probes, asset_count = totals
    max_files, max_file_bytes, max_source_bytes = limits
    limitations = []
    docs_site = any(DOCS_SITE_CONFIG_FILE.search(row['path']) for row in inventory)
    doc_files = []
    for row in inventory:
        if row['kind'] != 'file':
            continue
        if not docs_site and row['path'].startswith('docs/') and 'doc' not in row['roles']:
            row['roles'] = row['roles'] + ['doc']
        if 'doc' in row['roles']:
            doc_files.append(row['path'])
    if not files:
        limitations.append('No textual source captured; inspect inventory exclusions, unreadable files and budgets.')
    counts = Counter(row['status'] for row in inventory if row['kind'] == 'file')
    for status in ('truncated', 'not_loaded', 'unreadable'):
        if counts[status]:
            limitations.append(str(counts[status]) + ' files: ' + status + '; query inventory for paths and reasons.')
    if walk_errors:
        limitations.append('Directory enumeration failed: ' + ', '.join(walk_errors))
    coverage = {'inventory_complete_within_scope': not walk_errors,
                'capture_complete_within_scope': not walk_errors and not any(counts[s] for s in ('truncated', 'not_loaded', 'unreadable')),
                'file_status_counts': dict(counts), 'in_scope_files': sum(counts[s] for s in ('captured', 'truncated', 'not_loaded', 'unreadable', 'asset')),
                'excluded_subtrees': sum(r['kind'] == 'subtree' for r in inventory),
                'source_bytes_captured': total, 'source_read_attempts': source_reads, 'asset_probe_attempts': asset_probes,
                'limits': {'max_files_loaded': max_files, 'max_file_bytes': max_file_bytes, 'max_source_bytes': max_source_bytes},
                'denominator_note': 'All enumerated in-scope files; excluded subtree descendants are not counted. Listed/captured does not mean understood.'}
    coverage['assets_loaded'] = asset_count
    coverage['limits']['max_assets'] = MAX_ASSETS
    return limitations, coverage, doc_files


def _excluded_file_reason(path):
    """Why one file is listed but never read, or None to capture it."""
    if path.is_symlink() or secret_name(path.name):
        return 'symlink' if path.is_symlink() else 'credential-or-secret'
    if path.name.startswith('.') and path.name not in HIDDEN_FILES:
        return 'hidden-file-outside-declared-scope'
    if path.name.endswith('.lock') or path.name in {'package-lock.json', 'pnpm-lock.yaml'}:
        return 'dependency-lockfile'
    return None


class SnapshotFileCapture:
    """The running state of one snapshot walk: captured files, assets, inventory rows and the budgets they draw on.

    capture(path) records one file: an inventory row always, plus its text (source budget) or its asset facts
    (asset budget). The counters feed the coverage block of the snapshot.
    """

    def __init__(self, root, max_files, max_file_bytes, max_source_bytes):
        self.root = root
        self.max_files, self.max_file_bytes, self.max_source_bytes = max_files, max_file_bytes, max_source_bytes
        self.files, self.assets, self.inventory, self.env_hints = {}, {}, [], {}
        self.total = self.count = self.asset_count = self.source_reads = self.asset_probes = 0

    def capture(self, path):
        relative = path.relative_to(self.root).as_posix()
        row = {'path': relative, 'kind': 'file', 'roles': file_roles(relative)}
        self.inventory.append(row)
        if path.name in ENV_FILES and not path.is_symlink():
            self.keep_public_env_hints(path, relative)
        reason = _excluded_file_reason(path)
        if reason:
            row.update(status='excluded', reason=reason)
            return
        try:
            info = path.stat()
            if not stat.S_ISREG(info.st_mode):
                row.update(status='excluded', reason='not-a-regular-file')
                return
            row['size_bytes'] = info.st_size
            if path.suffix.lower() in ASSET_EXTS:
                self.capture_asset(path, relative, row, info)
            else:
                self.capture_source_text(path, relative, row, info)
        except UnicodeDecodeError:
            row.update(status='excluded', reason='non-UTF-8')
        except OSError as error:
            row.update(status='unreadable', reason=type(error).__name__)

    def keep_public_env_hints(self, path, relative):
        """The env file stays excluded (never in `files`, never shown to a model); only public URL values of
        non-secret keys are kept as host hints for the URL manifest."""
        try:
            if path.stat().st_size <= 200_000:
                hints = [line for line in redact_env(path.read_text(errors='replace')).splitlines() if not line.endswith('=<redacted>')]
                if hints:
                    self.env_hints[relative] = '\n'.join(hints) + '\n'
        except OSError:
            pass

    def capture_asset(self, path, relative, row, info):
        if self.asset_count >= MAX_ASSETS:
            row.update(status='not_loaded', reason='asset-budget', mtime_ns=info.st_mtime_ns)
            return
        self.asset_count += 1
        self.assets[relative] = {'size_bytes': info.st_size}
        if info.st_size <= 10_000_000:
            # Content hash, not mtime: identity must survive a fresh clone.
            self.assets[relative]['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
        if path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'}:
            self.asset_probes += 1
            self.assets[relative].update(probe_asset(path))
        row.update(status='asset', mtime_ns=info.st_mtime_ns)

    def capture_source_text(self, path, relative, row, info):
        if self.count >= self.max_files or self.total >= self.max_source_bytes:
            row.update(status='not_loaded', reason='snapshot-budget', mtime_ns=info.st_mtime_ns)
            return
        self.count += 1
        budget = min(self.max_file_bytes, self.max_source_bytes - self.total)
        self.source_reads += 1
        with path.open('rb') as stream:
            raw = stream.read(budget + 1)
        if b'\x00' in raw:
            row.update(status='excluded', reason='binary-file')
            return
        truncated = len(raw) > budget
        text = codecs.getincrementaldecoder('utf-8')().decode(raw[:budget], final=not truncated)
        self.files[relative] = text
        self.total += len(raw[:budget])
        row.update(status='truncated' if truncated else 'captured',
                   captured_bytes=len(text.encode()), sha256=hashlib.sha256(text.encode()).hexdigest())
        if truncated:
            row.update(reason='per-file-or-total-byte-budget', mtime_ns=info.st_mtime_ns)


def _is_hugo_site(root):
    return any((root / name).is_file() and re.search(r'(?im)^\s*(?:baseURL|theme|languageCode)\s*[=:]', (root / name).read_text(errors='replace'))
               for name in ('hugo.toml', 'hugo.yaml', 'hugo.yml', 'config.toml', 'config.yaml', 'config.yml')) or (root / 'archetypes').is_dir()


def _directory_walk_order(name):
    """Source dirs first, then other dirs, static/public asset dirs last."""
    lowered = name.lower()
    return (0 if lowered in SOURCE_DIRS else 2 if lowered in {'public', 'static', 'assets', 'images', 'img', 'media', 'uploads', 'fonts'} else 1, name)


PRIORITY_MANIFEST = re.compile(r'(?:^|/)(?:package\.json|composer\.json|style\.css|theme\.json|react-router\.config\.[cm]?[jt]s|'
                               r'routes\.ts|shopify\.app\.toml)$|^context/(?:bootstrap|project)\.json$|^agency\.config\.json$')


def _subtree_row(relative, reason, descendant_count=None):
    return {'path': relative, 'kind': 'subtree', 'status': 'excluded', 'reason': reason, 'descendant_count': descendant_count}


def _capture_next_manifests(root, relative_dir, file_capture):
    path = root / relative_dir
    if path.is_symlink():
        return
    for manifest in MANIFESTS:
        candidate = path / manifest
        if candidate.is_file() and not any(p.is_symlink() for p in [candidate, candidate.parent]):
            file_capture.capture(candidate)


class CandidateFileFilter:
    """The directory/file pruning of one snapshot: the built-in rules of `_excluded_dir_reason` plus the default /
    user exclude patterns. Excluded subtrees become inventory rows (`default-exclude:<pattern>`, `gitignored`, ...)."""

    def __init__(self, root, rules, hugo_site):
        self.root, self.rules, self.hugo_site = root, rules, hugo_site
        self.subtrees = {}               # relative dir -> [reason, descendant count or None]
        self.excluded_by_default = Counter()
        self._dir_reason_cache = {}

    def dir_reason(self, relative_dir):
        if relative_dir not in self._dir_reason_cache:
            name = posixpath.basename(relative_dir)
            reason = _excluded_dir_reason(self.root / relative_dir, name, relative_dir, '/' not in relative_dir, self.hugo_site)
            if reason is None and self.rules:
                pattern = self.rules.reason(relative_dir, is_dir=True)
                reason = 'default-exclude:' + pattern if pattern else None
            self._dir_reason_cache[relative_dir] = reason
        return self._dir_reason_cache[relative_dir]

    def prune(self, relative_dir, name=None):
        """For the fallback walk: True (and a subtree row) when the directory is excluded."""
        reason = self.dir_reason(relative_dir)
        if reason:
            self._record(relative_dir, reason, None)
        return bool(reason)

    def keep(self, relative):
        """For a listed file: False (and a subtree / file count) when an ancestor directory or the file is excluded."""
        parts = relative.split('/')
        for depth in range(1, len(parts)):
            directory = '/'.join(parts[:depth])
            reason = self.dir_reason(directory)
            if reason:
                self._record(directory, reason, 1)
                return False
        if self.rules:
            pattern = self.rules.reason(relative)
            if pattern:
                self.excluded_by_default[pattern] += 1
                return False
        return True

    def _record(self, directory, reason, count):
        entry = self.subtrees.setdefault(directory, [reason, 0 if count else None])
        if count and entry[1] is not None:
            entry[1] += count
        if reason.startswith('default-exclude:'):
            self.excluded_by_default[reason[len('default-exclude:'):]] += count or 1


def _priority_manifest_texts(root, paths, limit=200_000):
    texts = {}
    for relative in paths:
        if PRIORITY_MANIFEST.search(relative) and 'node_modules/' not in relative:
            path = root / relative
            try:
                if not path.is_symlink() and path.is_file() and path.stat().st_size <= limit:
                    texts[relative] = path.read_text(errors='replace')
            except OSError:
                continue
    return texts


def harness_manifest_texts(root, limit=200_000):
    """The harness hints (context/bootstrap.json, context/project.json, agency.config.json) even when context/ is
    excluded from capture: they name the primary site."""
    from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.primary_site_selection import HARNESS_MANIFESTS
    texts = {}
    for relative in HARNESS_MANIFESTS:
        path = root / relative
        try:
            if relative != 'package.json' and not path.is_symlink() and path.is_file() and path.stat().st_size <= limit:
                texts[relative] = path.read_text(errors='replace')
        except OSError:
            continue
    return texts


def _primary_site_order(root, paths, *, site_root=None):
    """(ordered paths, selection): the primary site, its workspace packages, WordPress modules/themes, then the rest."""
    from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.framework_detection import detect_sites
    from seo_agents.codebase_exploration.source_code_analysis.repository_snapshot.primary_site_selection import select_primary_site
    manifests = _priority_manifest_texts(root, paths)
    harness = harness_manifest_texts(root)
    manifests.update(harness)
    try:
        selection = select_primary_site(manifests, paths, detect_sites(manifests, paths), site_root=site_root)
    except Exception as error:  # ordering is an optimisation; never fail the snapshot over it
        selection = {'root': site_root, 'reason': 'selection-failed:' + type(error).__name__, 'excluded': []}
    primary_root = selection.get('root') or ''
    workspace = workspace_dependency_roots(manifests, primary_root) if primary_root else []
    extra = sorted({p.split('/')[0] + '/' + p.split('/')[1] for p in paths if p.startswith('modules/') and p.count('/') >= 2})
    extra += [r for r in [selection.get('runtime_root')] if r]
    ordered = order_for_capture(paths, primary_root, workspace, extra, walk_order=_directory_walk_order)
    selection['workspace_roots'] = workspace
    selection['harness_manifests'] = harness
    return ordered, selection


def _walk_repository(root, file_capture, hugo_site, walk_errors, *, rules=None, use_gitignore=True, site_root=None):
    """List the candidate files once (git or .gitignore-aware walk), prune excluded directories (listed as subtree rows),
    order them primary site first and capture every kept file. Returns the listing facts for `coverage`."""
    candidate_filter = CandidateFileFilter(root, rules, hugo_site)
    ignored = []
    try:
        listed, method = list_candidate_files(root, use_gitignore=use_gitignore, prune=candidate_filter.prune,
                                              ignored_subtrees=ignored)
    except OSError as error:
        walk_errors.append(type(error).__name__)
        listed, method = [], 'failed'
    kept = []
    for relative in listed:
        path = root / relative
        if not (path.is_file() or path.is_symlink()):
            continue                       # tracked but deleted, or a submodule directory
        if candidate_filter.keep(relative):
            kept.append(relative)
    for directory in ignored:
        if not any(directory == d or directory.startswith(d + '/') for d in candidate_filter.subtrees):
            candidate_filter.subtrees.setdefault(directory, ['gitignored', None])
    for directory, (reason, count) in sorted(candidate_filter.subtrees.items()):
        file_capture.inventory.append(_subtree_row(directory, reason, count))
        if posixpath.basename(directory) == '.next':
            _capture_next_manifests(root, directory, file_capture)
    ordered, selection = _primary_site_order(root, kept, site_root=site_root)
    for relative in ordered:
        file_capture.capture(root / relative)
    return {'listing_method': method, 'excluded_by_default': dict(sorted(candidate_filter.excluded_by_default.items())),
            'primary_site_root': selection.get('root'), 'primary_site': selection}


def snapshot_repository(repo_path=None, *, max_files=None, max_file_bytes=None, max_source_bytes=None,
                        extra_excludes=(), include=(), use_gitignore=True, site_root=None, all_sites=False):
    """Capture the checkout within the budgets and return the snapshot payload (files, assets, inventory, coverage).

    extra_excludes / include   gitwildmatch patterns added to / re-included from DEFAULT_EXCLUDES (`--exclude`,
                               `--include`, plus `exclude` / `include` in <repo>/context/seo/config.json)
    use_gitignore              False (`--no-gitignore`) lists every file instead of honouring .gitignore
    site_root / all_sites      the primary-site choice (`--site-root`, `--all-sites`); recorded in `scope` so
                               framework detection and route discovery honour it"""
    root = Path(repo_path or Path.cwd()).resolve()
    if not root.is_dir():
        raise ValueError('Repository directory does not exist')
    max_files = MAX_FILES if max_files is None else max_files
    max_file_bytes = MAX_FILE_BYTES if max_file_bytes is None else max_file_bytes
    max_source_bytes = MAX_SOURCE_BYTES if max_source_bytes is None else max_source_bytes
    if min(max_files, max_file_bytes, max_source_bytes) < 1:
        raise ValueError('Snapshot budgets must be positive')
    if site_root is None:
        configured = _seo_config(root).get('site_root')
        site_root = configured if isinstance(configured, str) else None
    file_capture = SnapshotFileCapture(root, max_files, max_file_bytes, max_source_bytes)
    hugo_site = _is_hugo_site(root)
    walk_errors = []
    listing = _walk_repository(root, file_capture, hugo_site, walk_errors,
                               rules=load_exclude_overrides(root, extra_excludes, include),
                               use_gitignore=use_gitignore, site_root=site_root)
    limitations, coverage, doc_files = _limitations_coverage_and_doc_files(
        file_capture.inventory, file_capture.files, walk_errors,
        (file_capture.total, file_capture.source_reads, file_capture.asset_probes, file_capture.asset_count),
        (max_files, max_file_bytes, max_source_bytes))
    coverage.update(listing_method=listing['listing_method'], excluded_by_default=listing['excluded_by_default'],
                    primary_site_root=listing['primary_site_root'])
    payload = {'files': file_capture.files, 'assets': file_capture.assets, 'limitations': limitations,
               'doc_files': sorted(doc_files), 'env_hints': file_capture.env_hints,
               'inventory': sorted(file_capture.inventory, key=lambda r: r['path']), 'coverage': coverage,
               'scope': {'site_root': site_root, 'all_sites': bool(all_sites), 'primary_site': listing['primary_site']}}
    payload['sha256'] = content_identity(payload)
    payload['observed_at'] = datetime.now(timezone.utc).isoformat()
    return payload


class RepositorySnapshotTool:
    """Tool: capture one bounded, read-only snapshot of a repository (content-hash identity, secrets redacted).

    The exclude / gitignore / site-root options given to the constructor apply to every capture."""

    name = 'repository_snapshot'

    def __init__(self, *, extra_excludes=(), include=(), use_gitignore=True, site_root=None, all_sites=False):
        self.options = {'extra_excludes': tuple(extra_excludes or ()), 'include': tuple(include or ()),
                        'use_gitignore': use_gitignore, 'site_root': site_root, 'all_sites': all_sites}

    def capture(self, repo_path=None, *, max_files=None, max_file_bytes=None, max_source_bytes=None, **options):
        return snapshot_repository(repo_path, max_files=max_files, max_file_bytes=max_file_bytes,
                                   max_source_bytes=max_source_bytes, **{**self.options, **options})
