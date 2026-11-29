"""LocalShellCommandRunner: run `bash -c <command>` on this machine, safely enough for an unattended agent.

    - every command has a timeout (default 120 s); on timeout the whole process group is killed and the result is
      CommandResult(stdout, stderr + '\\n[timeout after Ns, process group killed]', 124);
    - stdout and stderr are each capped at `max_output_bytes` (the rest is dropped, with a marker);
    - the child gets safe_env() (no tokens or API keys) plus `env`, unless inherit_env=True;
    - stream=True echoes output lines to this process's stdout while capturing them.

There is no sandbox: the command runs as the current user.
"""

from __future__ import annotations

import os
import signal
import subprocess
import sys
import threading
from pathlib import Path

from seo_agents.shared.command_runner.command_result import CommandResult
from seo_agents.shared.command_runner.command_runner import CommandRunner
from seo_agents.shared.command_runner.safe_environment import safe_env

DEFAULT_TIMEOUT = 120
DEFAULT_MAX_OUTPUT_BYTES = 2_000_000
TIMEOUT_EXIT_CODE = 124
TRUNCATED_MARKER = '\n[output truncated at {limit} bytes]'


def child_environment(env=None, *, inherit_env=False):
    if inherit_env:
        merged = dict(os.environ)
        merged.update({key: str(value) for key, value in (env or {}).items() if value is not None})
        return merged
    return safe_env(env)


def kill_process_group(process):
    """SIGKILL the session the child leads (bash -> npm -> node ...), then reap the child."""
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        pass
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        pass


class CappedReader(threading.Thread):
    """Drain one pipe into memory up to `limit` bytes (the rest is read and dropped, so the child never blocks)."""

    def __init__(self, pipe, limit, echo=None):
        super().__init__(daemon=True)
        self.pipe, self.limit, self.echo = pipe, limit, echo
        self.chunks, self.size, self.truncated = [], 0, False

    def run(self):
        for line in iter(self.pipe.readline, b''):
            if self.echo is not None:
                self.echo.write(line.decode(errors='replace'))
                self.echo.flush()
            room = self.limit - self.size
            if room <= 0:
                self.truncated = True
                continue
            if len(line) > room:
                line, self.truncated = line[:room], True
            self.chunks.append(line)
            self.size += len(line)
        self.pipe.close()

    def text(self):
        text = b''.join(self.chunks).decode(errors='replace')
        return text + (TRUNCATED_MARKER.format(limit=self.limit) if self.truncated else '')


class LocalShellCommandRunner(CommandRunner):
    def run(self, command, env=None, *, cwd=None, timeout=DEFAULT_TIMEOUT, stream=False,
            max_output_bytes=DEFAULT_MAX_OUTPUT_BYTES, inherit_env=False):
        if not timeout or timeout <= 0:
            raise ValueError('LocalShellCommandRunner.run needs a positive timeout')
        try:
            process = subprocess.Popen(['bash', '-c', command], cwd=None if cwd is None else str(cwd),
                                       stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                       env=child_environment(env, inherit_env=inherit_env), start_new_session=True)
        except OSError as error:
            return CommandResult('', 'could not start bash: ' + type(error).__name__ + ': ' + str(error), 127)
        readers = [CappedReader(process.stdout, max_output_bytes, sys.stdout if stream else None),
                   CappedReader(process.stderr, max_output_bytes)]
        for reader in readers:
            reader.start()
        timed_out = False
        try:
            exit_code = process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            kill_process_group(process)
            exit_code = TIMEOUT_EXIT_CODE
        except BaseException:
            kill_process_group(process)
            raise
        if not timed_out:
            # bash exited; kill anything it left running in its group so pipes close and nothing outlives the call
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except (ProcessLookupError, PermissionError, OSError):
                pass
        for reader in readers:
            reader.join(timeout=5)
        stdout, stderr = readers[0].text(), readers[1].text()
        if timed_out:
            stderr += '\n[timeout after ' + str(timeout) + 's, process group killed]'
        return CommandResult(stdout, stderr, exit_code)

    def write(self, path, content):
        if isinstance(content, str):
            content = content.encode()
        dest = Path(path)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(content)

    def read(self, path, max_bytes=None):
        with Path(path).open('rb') as handle:
            return handle.read() if max_bytes is None else handle.read(max_bytes)
