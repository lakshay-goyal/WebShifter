"""The client's own checks, detected from the platform (spec A5) or read from `context/seo/fix.config.json`.

    Hydrogen  (apps/storefront/package.json depends on @shopify/hydrogen)
              bun run typecheck, bun run build in apps/storefront; the same pair in apps/admin when a changed file is
              under it
    WordPress (agency.config.json plus wordpress/)
              php -l <file> per changed .php file, then bun run check at the root; with --with-runtime and a running
              `wordpress` compose service, bun run test:storefront (or `npx wp-env run cli wp eval 'echo 1;'` when
              .wp-env.json exists)

Override: `{"checks": [{"name", "cwd", "cmd", "timeout"}]}`; `cmd` is a list (or a string split with shlex) and may
contain `{file}` to run once per changed file. A check whose tool or package script is missing is `unavailable`.
"""

from __future__ import annotations

import json
import re
import shlex
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable

from seo_agents.seo_fix import _runner

DEFAULT_CHECK_TIMEOUT = 900
OUTPUT_TAIL = 4000


@dataclass
class CheckSpec:
    name: str
    cmd: list[str]
    cwd: str = '.'
    timeout: int = DEFAULT_CHECK_TIMEOUT
    file: str | None = None          # set for per-file checks (php -l)


@dataclass
class CheckResult:
    name: str
    cwd: str
    status: str                      # passed | failed | unavailable
    seconds: float
    file: str | None = None
    output: str = ''
    files: list[str] = field(default_factory=list)   # client-relative files named in the output

    def as_dict(self) -> dict[str, Any]:
        out = asdict(self)
        if not out['file']:
            out.pop('file')
        if self.status == 'passed':
            out.pop('output')
        return out


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        return None


def detect_platform(root: Path) -> str | None:
    pkg = _read_json(root / 'apps' / 'storefront' / 'package.json')
    if isinstance(pkg, dict):
        deps = {**(pkg.get('dependencies') or {}), **(pkg.get('devDependencies') or {})}
        if '@shopify/hydrogen' in deps:
            return 'hydrogen'
    if (root / 'agency.config.json').is_file() and (root / 'wordpress').is_dir():
        return 'wordpress'
    return None


def _config_checks(root: Path, config_path: Path, changed: list[str]) -> list[CheckSpec] | None:
    data = _read_json(config_path)
    if not isinstance(data, dict) or not isinstance(data.get('checks'), list):
        return None
    specs: list[CheckSpec] = []
    for item in data['checks']:
        if not isinstance(item, dict) or not item.get('cmd'):
            continue
        cmd = item['cmd'] if isinstance(item['cmd'], list) else shlex.split(str(item['cmd']))
        base = CheckSpec(str(item.get('name') or cmd[0]), [str(c) for c in cmd], str(item.get('cwd') or '.'),
                         int(item.get('timeout') or DEFAULT_CHECK_TIMEOUT))
        if any('{file}' in c for c in base.cmd):
            for rel in changed:
                specs.append(CheckSpec(base.name, [c.replace('{file}', rel) for c in base.cmd], base.cwd,
                                       base.timeout, file=rel))
        else:
            specs.append(base)
    return specs


def detect_checks(root: Path, changed_files: list[str] | None = None, *, with_runtime: bool = False,
                  config_path: Path | None = None,
                  runner: Callable[..., _runner.CmdResult] | None = None) -> list[CheckSpec]:
    root = Path(root)
    changed = list(changed_files or [])
    configured = _config_checks(root, config_path or root / 'context' / 'seo' / 'fix.config.json', changed)
    if configured is not None:
        return configured
    platform = detect_platform(root)
    specs: list[CheckSpec] = []
    if platform == 'hydrogen':
        apps = ['apps/storefront'] + (['apps/admin'] if any(f.startswith('apps/admin/') for f in changed)
                                      and (root / 'apps' / 'admin' / 'package.json').is_file() else [])
        for app in apps:
            label = app.rsplit('/', 1)[-1]
            specs.append(CheckSpec(f'typecheck:{label}', ['bun', 'run', 'typecheck'], app))
            specs.append(CheckSpec(f'build:{label}', ['bun', 'run', 'build'], app))
    elif platform == 'wordpress':
        for rel in changed:
            if rel.endswith('.php'):
                specs.append(CheckSpec('php-lint', ['php', '-l', rel], '.', 120, file=rel))
        specs.append(CheckSpec('check', ['bun', 'run', 'check'], '.'))
        if with_runtime:
            if (root / '.wp-env.json').is_file():
                specs.append(CheckSpec('wp-env', ['npx', 'wp-env', 'run', 'cli', 'wp', 'eval', 'echo 1;'], '.'))
            else:
                run = runner or _runner.run
                ps = run(['docker', 'compose', 'ps', '--services', '--filter', 'status=running'], cwd=root,
                         timeout=60)
                if ps.ok and 'wordpress' in ps.stdout.split():
                    specs.append(CheckSpec('test:storefront', ['bun', 'run', 'test:storefront'], '.'))
    return specs


def fast_checks_for(root: Path, rel: str, full: list[CheckSpec]) -> list[CheckSpec]:
    """The quickest check that covers one file: php -l, tsc --noEmit, else the full list."""
    if rel.endswith('.php'):
        return [CheckSpec('php-lint', ['php', '-l', rel], '.', 120, file=rel)]
    if detect_platform(root) == 'hydrogen' and rel.endswith(('.ts', '.tsx')) and rel.startswith('apps/storefront/'):
        return [CheckSpec('tsc', ['bunx', 'tsc', '--noEmit', '-p', 'apps/storefront'], '.')]
    return [c for c in full if c.file is None or c.file == rel]


def _script_missing(root: Path, spec: CheckSpec) -> bool:
    """`bun run <script>` / `npm run <script>` where package.json has no such script."""
    if len(spec.cmd) >= 3 and spec.cmd[0] in ('bun', 'npm', 'pnpm', 'yarn') and spec.cmd[1] == 'run':
        pkg = _read_json(root / spec.cwd / 'package.json')
        scripts = pkg.get('scripts') if isinstance(pkg, dict) else None
        return not isinstance(scripts, dict) or spec.cmd[2] not in scripts
    return False


_TSC = re.compile(r'^\s*([^\s:()][^:()\n]*?\.[A-Za-z]{1,5})\((\d+),(\d+)\)', re.M)
_PHP = re.compile(r' in (\S+?\.php) on line \d+')
_PATHLIKE = re.compile(r'([\w./$@\-\[\]]+\.(?:tsx?|jsx?|mjs|php|json|css|liquid|html?))')


def files_named(output: str, root: Path, cwd: str, candidates: list[str]) -> list[str]:
    """Client-relative paths named in check output (tsc `path(line,col)`, php `in <file> on line N`, any path)."""
    root = Path(root).resolve()
    found: list[str] = []
    raw = [m.group(1) for m in _TSC.finditer(output)] + [m.group(1) for m in _PHP.finditer(output)]
    raw += [m.group(1) for m in _PATHLIKE.finditer(output)]
    for item in raw:
        for base in (root / cwd, root):
            path = Path(item) if Path(item).is_absolute() else base / item
            try:
                rel = path.resolve().relative_to(root).as_posix()
            except (ValueError, OSError):
                continue
            if rel in candidates and rel not in found:
                found.append(rel)
                break
    return found


def run_checks(root: Path, specs: list[CheckSpec], candidates: list[str] | None = None,
               runner: Callable[..., _runner.CmdResult] | None = None) -> list[CheckResult]:
    run = runner or _runner.run
    root = Path(root)
    results: list[CheckResult] = []
    for spec in specs:
        started = time.monotonic()
        if _script_missing(root, spec):
            results.append(CheckResult(spec.name, spec.cwd, 'unavailable', 0.0, spec.file,
                                       f'script {spec.cmd[2]!r} not in {spec.cwd}/package.json'))
            continue
        result = run(spec.cmd, cwd=root / spec.cwd, timeout=spec.timeout)
        seconds = round(time.monotonic() - started, 2)
        if result.unavailable:
            status = 'unavailable'
        else:
            status = 'passed' if result.returncode == 0 else 'failed'
        output = result.output[-OUTPUT_TAIL:]
        named = files_named(result.output, root, spec.cwd, candidates or []) if status == 'failed' else []
        if status == 'failed' and spec.file and spec.file in (candidates or []) and spec.file not in named:
            named.append(spec.file)
        results.append(CheckResult(spec.name, spec.cwd, status, seconds, spec.file, output, named))
    return results


def checks_failed(results: list[CheckResult]) -> bool:
    return any(r.status == 'failed' for r in results)


def first_error_line(results: list[CheckResult]) -> str:
    for r in results:
        if r.status == 'failed':
            for line in r.output.splitlines():
                if line.strip():
                    return line.strip()[:300]
            return f'{r.name} failed'
    return ''
