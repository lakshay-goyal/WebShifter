"""LocalCheckout: pipeline step `prepare`, resolve the client path the user passed and read its git state.

Nothing is cloned or copied: the stages read the user's own checkout in place. When the path is inside a git
repository, the commit, branch and dirty flag are recorded (git is called with a 15 s timeout through the
LocalShellCommandRunner); for a plain folder all three are None.
"""

from __future__ import annotations

import shlex
from pathlib import Path

from seo_agents.shared.command_runner import LocalShellCommandRunner
from seo_agents.shared.errors.exceptions import InvalidInputError

GIT_TIMEOUT = 15


class LocalCheckout:
    def __init__(self, runner=None):
        self.runner = runner or LocalShellCommandRunner()

    def git(self, root, *args):
        command = 'git -C ' + shlex.quote(str(root)) + ' ' + ' '.join(shlex.quote(arg) for arg in args)
        return self.runner.run(command, timeout=GIT_TIMEOUT)

    def prepare(self, path) -> dict:
        """{'repo_path', 'commit_sha', 'branch', 'dirty'}; InvalidInputError when `path` is missing or not a folder."""
        root = Path(path).expanduser().resolve()
        if not root.is_dir():
            raise InvalidInputError(str(path) + ' is not a directory')
        facts = {'repo_path': str(root), 'commit_sha': None, 'branch': None, 'dirty': None}
        if not self.git(root, 'rev-parse', '--show-toplevel').success:
            return facts
        head = self.git(root, 'rev-parse', 'HEAD')
        facts['commit_sha'] = head.stdout.strip() or None if head.success else None
        branch = self.git(root, 'branch', '--show-current')
        facts['branch'] = (branch.stdout.strip() or None) if branch.success else None
        status = self.git(root, 'status', '--porcelain')
        facts['dirty'] = bool(status.stdout.strip()) if status.success else None
        return facts
