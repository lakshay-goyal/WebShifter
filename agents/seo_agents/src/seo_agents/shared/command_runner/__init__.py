"""Command runner: run one shell command on this machine with a timeout, a process-group kill, an output cap and a
credential-free environment by default.

Files, in reading order:
    command_result.py               CommandResult: stdout, stderr, exit code (+ `success`) of one command
    command_runner.py               CommandRunner: the abstract interface (run, write, read, close)
    safe_environment.py             safe_env(): the allowlisted environment child processes get by default
    local_shell_command_runner.py   LocalShellCommandRunner: runs `bash -c` in its own process group

There is no sandbox: commands run as the current user. Timeouts used by callers: git 15 s, `php -l` 30 s,
typecheck / build 900 s (SEO_FIX_CHECK_TIMEOUT), claude / codex CLI 600 s, dependency installs 900 s.
"""

from seo_agents.shared.command_runner.command_result import CommandResult
from seo_agents.shared.command_runner.command_runner import CommandRunner
from seo_agents.shared.command_runner.local_shell_command_runner import (LocalShellCommandRunner, TIMEOUT_EXIT_CODE,
                                                                         DEFAULT_TIMEOUT, DEFAULT_MAX_OUTPUT_BYTES)
from seo_agents.shared.command_runner.safe_environment import safe_env

__all__ = ['CommandResult', 'CommandRunner', 'LocalShellCommandRunner', 'TIMEOUT_EXIT_CODE', 'DEFAULT_TIMEOUT',
           'DEFAULT_MAX_OUTPUT_BYTES', 'safe_env']
