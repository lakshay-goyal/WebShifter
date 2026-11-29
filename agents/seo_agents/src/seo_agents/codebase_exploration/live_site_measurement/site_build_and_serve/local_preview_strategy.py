"""LocalPreviewStrategy: measure the client's own local preview / dev stack (opt-in, B8).

Enabled by `local_preview=True` (or SEO_LOCAL_PREVIEW=1). It looks for an already-running local server, in order:
SEO_SITE_URL-style explicit `site_url` is handled earlier by DeployedSiteUrlStrategy; here the candidates are
AGENCY_BASE_URL, `context/bootstrap.json` runtime.site_url, `config/runtime.json` httpPort and `.env` WP_HOME.
Each is health-checked (GET / plus /wp-json/agency/v1/health for WordPress, 2 s timeout).

Only with `start_preview=True` (or SEO_START_PREVIEW=1) does it start the client's own preview:
  - JS sites: the package `preview` script in the primary site root (never installs; fails when node_modules is missing);
  - WordPress: `docker compose up -d --wait` in the client root when compose.yaml exists and `docker info` succeeds;
    `docker compose stop` runs on close only because the agent started it.

The served site's provenance is recorded: bootstrap runtime.catalog_mode starting with `prototype` sets
`catalog_mode='prototype'` (instance data is the prototype catalog, not the admin catalog).
"""

from __future__ import annotations

import json
import os
from pathlib import Path
import re
import subprocess

from seo_agents.codebase_exploration.live_site_measurement.http_probe import probe
from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.served_site import ServedSite

HEALTH_TIMEOUT_SECONDS = 2
WORDPRESS_HEALTH_PATH = '/wp-json/agency/v1/health'
LOCAL_HOSTS = {'localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1'}


def _env_switch(name, explicit):
    """explicit bool wins; else the registered setting in utils/config.py."""
    if explicit is not None:
        return bool(explicit)
    from seo_agents.utils.config import setting_flag
    return setting_flag(name)


def local_preview_enabled(explicit=None):
    return _env_switch('SEO_LOCAL_PREVIEW', explicit)


def start_preview_enabled(explicit=None):
    return _env_switch('SEO_START_PREVIEW', explicit)


def _read_json(path):
    try:
        data = json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _is_local_url(url):
    match = re.match(r'^https?://(\[[^\]]+\]|[^/:]+)(?::\d+)?(?:/|$)', url or '')
    return bool(match) and match.group(1).lower() in LOCAL_HOSTS


def is_wordpress(fingerprint):
    return 'wordpress' in str((fingerprint or {}).get('primary') or '') or 'wordpress' in str((fingerprint or {}).get('family') or '')


def local_base_url_candidates(root, fingerprint=None, *, environment=None):
    """Ordered, de-duplicated local base URLs the client declares (only http(s) URLs on a local host)."""
    root, env = Path(root), os.environ if environment is None else environment
    found = []
    if env.get('AGENCY_BASE_URL'):
        found.append(env['AGENCY_BASE_URL'])
    runtime = _read_json(root / 'context' / 'bootstrap.json').get('runtime') or {}
    if isinstance(runtime, dict) and isinstance(runtime.get('site_url'), str):
        found.append(runtime['site_url'])
    port = _read_json(root / 'config' / 'runtime.json').get('httpPort')
    if isinstance(port, int) or (isinstance(port, str) and port.isdigit()):
        found.append(f'http://127.0.0.1:{int(port)}')
    try:
        text = (root / '.env').read_text(errors='replace') if (root / '.env').stat().st_size <= 200_000 else ''
    except OSError:
        text = ''
    match = re.search(r'(?m)^\s*(?:export\s+)?WP_HOME\s*=\s*["\']?(https?://[^"\'\s]+)', text)
    if match:
        found.append(match.group(1))
    elif is_wordpress(fingerprint) and (root / 'compose.yaml').is_file():
        found.append('http://localhost:8080')  # bin/dev.mjs default `WP_HOME || http://localhost:8080`
    out = []
    for url in found:
        url = url.strip().rstrip('/')
        if _is_local_url(url) and url not in out:
            out.append(url)
    return out


def base_url_answers(base_url, *, wordpress=False, timeout=HEALTH_TIMEOUT_SECONDS):
    """GET / answers 2xx/3xx (and, for WordPress, the agency health endpoint answers when it exists)."""
    def ok(url):
        result = probe({'url': url, 'timeout': timeout, 'max_body_bytes': 4096})
        status = result.get('http_status') or (result.get('redirect_chain') or [{}])[0].get('http_status')
        return isinstance(status, int) and 200 <= status < 400
    if not ok(base_url + '/'):
        return False
    if wordpress:
        health = probe({'url': base_url + WORDPRESS_HEALTH_PATH, 'timeout': timeout, 'max_body_bytes': 4096})
        # A 404 means the health route is not installed: / already answered, so the site is up.
        return health.get('http_status') in {None, 404} or 200 <= (health.get('http_status') or 0) < 400
    return True


def catalog_mode(root):
    runtime = _read_json(Path(root) / 'context' / 'bootstrap.json').get('runtime') or {}
    mode = runtime.get('catalog_mode') if isinstance(runtime, dict) else None
    return 'prototype' if isinstance(mode, str) and mode.lower().startswith('prototype') else None


class ComposeStack:
    """Process-like handle: close() runs `docker compose stop` (only ever created when the agent started the stack)."""

    def __init__(self, root, log, runner=subprocess.run):
        self.root, self.log, self.runner = root, log, runner

    def stop(self):
        try:
            self.runner(['docker', 'compose', 'stop'], cwd=self.root, capture_output=True, timeout=120, check=False)
            self.log.append('stopped the docker compose stack the agent started')
        except (OSError, subprocess.SubprocessError):
            pass


class LocalPreviewServedSite(ServedSite):
    """ServedSite with provenance (`started_by_agent`, `catalog_mode`) and compose teardown."""

    def __init__(self, base_url, *, started_by_agent=False, catalog=None, stack=None, **kwargs):
        super().__init__('local-preview', base_url, **kwargs)
        self.started_by_agent, self.catalog_mode, self._stack = started_by_agent, catalog, stack

    def describe(self):
        return {**super().describe(), 'started_by_agent': self.started_by_agent,
                **({'catalog_mode': self.catalog_mode} if self.catalog_mode else {})}

    def close(self):
        super().close()
        if self._stack is not None:
            self._stack.stop()
            self._stack = None


class LocalPreviewStrategy:
    """Opt-in: an already-running local preview first; start the client's own preview only with start_preview."""

    def __init__(self, *, answers=base_url_answers, runner=subprocess.run):
        self.answers, self.runner = answers, runner

    def try_serve(self, request):
        if not local_preview_enabled(getattr(request, 'local_preview', None)) and \
                not start_preview_enabled(getattr(request, 'start_preview', None)):
            return None
        root, fingerprint, log, limitations = request.root, request.fingerprint, request.log, request.limitations
        wordpress = is_wordpress(fingerprint)
        catalog = catalog_mode(root)
        candidates = local_base_url_candidates(root, fingerprint)
        for base in candidates:
            if self.answers(base, wordpress=wordpress):
                log.append(f'measuring the running local preview {base}')
                return LocalPreviewServedSite(base, catalog=catalog, log=log, limitations=limitations)
        if not start_preview_enabled(getattr(request, 'start_preview', None)):
            limitations.append('Local preview enabled but nothing answered on ' + (', '.join(candidates) or 'no declared URL')
                               + '; pass start_preview to start the client preview.')
            return None
        if wordpress:
            return self._start_compose(root, candidates, catalog, log, limitations)
        return self._start_package_preview(request, catalog)

    def _start_compose(self, root, candidates, catalog, log, limitations):
        if not any((root / name).is_file() for name in ('compose.yaml', 'compose.yml', 'docker-compose.yml')):
            limitations.append('start_preview: no compose.yaml in the client root; cannot start the WordPress stack.')
            return None
        try:
            if self.runner(['docker', 'info'], capture_output=True, timeout=20, check=False).returncode != 0:
                limitations.append('start_preview: `docker info` failed (Docker not running); source-only mode.')
                return None
            up = self.runner(['docker', 'compose', 'up', '-d', '--wait'], cwd=root, capture_output=True, timeout=600, check=False)
        except (OSError, subprocess.SubprocessError) as error:
            limitations.append('start_preview: docker compose could not run (' + type(error).__name__ + ').')
            return None
        stack = ComposeStack(root, log, self.runner)
        if up.returncode != 0:
            stack.stop()
            limitations.append('start_preview: `docker compose up -d --wait` failed; source-only mode.')
            return None
        for base in candidates or ['http://localhost:8080']:
            if self.answers(base, wordpress=True):
                log.append(f'started docker compose stack; measuring {base}')
                return LocalPreviewServedSite(base, started_by_agent=True, catalog=catalog, stack=stack, log=log, limitations=limitations)
        stack.stop()
        limitations.append('start_preview: the compose stack started but no declared URL answered.')
        return None

    def _start_package_preview(self, request, catalog):
        from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.dependency_installation import install_plan
        from seo_agents.codebase_exploration.live_site_measurement.site_build_and_serve.preview_server import start_preview
        root, fingerprint, log, limitations = request.root, request.fingerprint, request.log, request.limitations
        site_root = (fingerprint.get('primary_site') or {}).get('root')
        package_dir = root / (site_root if site_root and site_root != '.' else Path(fingerprint.get('package_json') or 'package.json').parent)
        scripts = _read_json(package_dir / 'package.json').get('scripts') or {}
        if 'preview' not in scripts:
            limitations.append(f'start_preview: no `preview` script in {package_dir.relative_to(root) or "."}/package.json.')
            return None
        if not (package_dir / 'node_modules').is_dir() and not (root / 'node_modules').is_dir():
            limitations.append('start_preview: node_modules is missing; install the client dependencies first (the agent never installs).')
            return None
        manager = install_plan(root, fingerprint).get('manager') or fingerprint.get('package_manager') or 'npm'
        served = start_preview(manager, 'preview', package_dir, fingerprint, None, log, limitations)
        if served is None:
            return None
        local = LocalPreviewServedSite(served.base_url, started_by_agent=True, catalog=catalog, log=log, limitations=limitations)
        local._process, served._process = served._process, None
        return local
