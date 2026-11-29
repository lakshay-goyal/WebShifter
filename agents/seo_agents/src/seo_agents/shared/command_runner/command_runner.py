"""CommandRunner: the interface every runner implements (run a shell command, write a file, read a file, close)."""

from abc import ABC, abstractmethod


class CommandRunner(ABC):
    """Run shell commands and write / read files."""

    @abstractmethod
    def run(self, command, env=None, *, cwd=None, timeout=120, stream=False, max_output_bytes=2_000_000,
            inherit_env=False):
        """Run `command` with bash; extra `env` variables are added for this command only. Returns a CommandResult."""

    @abstractmethod
    def write(self, path, content):
        """Write `content` (str or bytes) to `path`, creating parent folders."""

    @abstractmethod
    def read(self, path, max_bytes=None):
        """The bytes of the file at `path`; only its first `max_bytes` bytes when a limit is given."""

    def close(self):
        """Release whatever the runner holds (nothing by default)."""

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
