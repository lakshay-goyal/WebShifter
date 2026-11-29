"""The one place seo-fix starts a process.

Uses `seo_agents.shared.command_runner.LocalShellCommandRunner` (spec A6) when it is importable; otherwise
`subprocess.run` with list arguments, a timeout, and a kill of the whole process group on timeout. A command whose
executable is not on PATH comes back as `unavailable` instead of raising, so a missing `php` or `bun` is reported, not
treated as a failure.
"""

from __future__ import annotations

import os
import shlex
import shutil
import signal
import subprocess
from dataclasses import dataclass
from pathlib import Path

from seo_agents.shared.errors.error_reporting import describe_error

DEFAULT_TIMEOUT = 120
MAX_OUTPUT_CHARS = 2_000_000


@dataclass
class CmdResult:
    stdout: str
    stderr: str
    returncode: int
    unavailable: bool = False
    timed_out: bool = False

    @property
    def ok(self) -> bool:
        return self.returncode == 0 and not self.unavailable

    @property
    def output(self) -> str:
        return (self.stdout or '') + (self.stderr or '')


def _shared_runner():
    try:
        from seo_agents.shared.command_runner import LocalShellCommandRunner  # type: ignore[import-not-found]
    except Exception:  # noqa: BLE001 - optional dependency from another work item
        return None
    try:
        return LocalShellCommandRunner()
    except Exception:  # noqa: BLE001
        return None


def _via_shared(runner, args: list[str], cwd: Path, timeout: int, env: dict[str, str] | None) -> CmdResult:
    result = runner.run(shlex.join(args), env, cwd=str(cwd), timeout=timeout, inherit_env=True)
    code = getattr(result, 'returncode', None)
    if code is None:
        code = getattr(result, 'exit_code', 1)
    return CmdResult(str(getattr(result, 'stdout', '') or ''), str(getattr(result, 'stderr', '') or ''), int(code))


def _via_subprocess(args: list[str], cwd: Path, timeout: int, env: dict[str, str] | None) -> CmdResult:
    full_env = {**os.environ, **(env or {})}
    proc = subprocess.Popen(args, cwd=str(cwd), env=full_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                            text=True, errors='replace', start_new_session=True)
    try:
        out, err = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            proc.kill()
        out, err = proc.communicate()
        return CmdResult(out[-MAX_OUTPUT_CHARS:], (err or '')[-MAX_OUTPUT_CHARS:] + f'\ntimed out after {timeout}s',
                         124, timed_out=True)
    return CmdResult(out[-MAX_OUTPUT_CHARS:], err[-MAX_OUTPUT_CHARS:], proc.returncode)


def run(args: list[str], cwd: Path | str, timeout: int = DEFAULT_TIMEOUT, env: dict[str, str] | None = None,
        *, use_shared: bool = True) -> CmdResult:
    """Run `args` (a list, never a shell string) in `cwd` with a hard timeout."""
    if not args:
        raise ValueError('empty command')
    if timeout is None or timeout <= 0:
        raise ValueError('every command needs a positive timeout')
    if shutil.which(args[0], path=(env or {}).get('PATH') or None) is None \
            and not Path(args[0]).is_absolute():
        return CmdResult('', f'{args[0]}: not found on PATH', 127, unavailable=True)
    cwd = Path(cwd)
    shared = _shared_runner() if use_shared else None
    if shared is not None:
        try:
            return _via_shared(shared, list(args), cwd, int(timeout), env)
        except TypeError:
            pass  # a signature we do not know; fall back
        except Exception as exc:  # noqa: BLE001 - e.g. the shared runner's own timeout error
            return CmdResult('', describe_error(exc), 124, timed_out='timeout' in repr(exc).lower())
    return _via_subprocess(list(args), cwd, int(timeout), env)
