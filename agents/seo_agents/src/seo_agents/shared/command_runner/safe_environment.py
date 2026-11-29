"""safe_env(): the credential-free environment a child process gets unless the caller passes inherit_env=True.

Only allowlisted variables reach the child (PATH, HOME, locale, package-manager caches, proxies, CA bundles); a name
that looks like a secret (token, secret, password, api key, auth, credential, private, session, cookie) never does,
even when it is allowlisted or passed in `extra`. Telemetry of common JS tooling is switched off.

The same rules as codebase_exploration/live_site_measurement/site_build_and_serve/credential_free_environment.py,
which the site build uses; this copy sits in shared/ so the runner does not import a stage package.
"""

from __future__ import annotations

import os
import re

SAFE_ENV_KEYS = frozenset({
    'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LANGUAGE', 'TERM', 'TZ', 'TMPDIR', 'TEMP', 'TMP',
    'NODE_ENV', 'NODE_OPTIONS', 'NVM_DIR', 'VOLTA_HOME', 'COREPACK_HOME', 'PNPM_HOME', 'BUN_INSTALL',
    'GEM_HOME', 'GEM_PATH', 'BUNDLE_PATH', 'GOPATH', 'GOCACHE', 'GOROOT', 'PYTHONPATH',
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy',
    'SSL_CERT_FILE', 'SSL_CERT_DIR', 'NODE_EXTRA_CA_CERTS', 'PLAYWRIGHT_BROWSERS_PATH'})
SAFE_ENV_PREFIXES = ('LC_', 'XDG_')
SAFE_NPM_CONFIG = frozenset({'npm_config_cache', 'npm_config_registry', 'npm_config_prefix', 'npm_config_userconfig',
                             'npm_config_update_notifier', 'npm_config_fund', 'npm_config_audit',
                             'npm_config_loglevel'})
SECRET_NAME = re.compile(r'(?i)token|secret|passw|api[_-]?key|auth|credential|private|session|cookie')
CHILD_DEFAULTS = {'NEXT_TELEMETRY_DISABLED': '1', 'ASTRO_TELEMETRY_DISABLED': '1', 'NUXT_TELEMETRY_DISABLED': '1',
                  'GATSBY_TELEMETRY_DISABLED': '1', 'STORYBOOK_DISABLE_TELEMETRY': '1', 'DO_NOT_TRACK': '1',
                  'npm_config_update_notifier': 'false'}


def allowed_name(key):
    return ((key in SAFE_ENV_KEYS or key.startswith(SAFE_ENV_PREFIXES) or key.endswith('_TELEMETRY_DISABLED')
             or key in SAFE_NPM_CONFIG) and not SECRET_NAME.search(key))


def safe_env(extra=None, base=None):
    """Allowlisted environment for a child process (never tokens or API keys), plus `extra` (secret names dropped)."""
    base = os.environ if base is None else base
    env = {key: value for key, value in base.items() if allowed_name(key)}
    env.update(CHILD_DEFAULTS)
    for key, value in (extra or {}).items():
        if value is not None and not SECRET_NAME.search(key):
            env[key] = str(value)
    return env
