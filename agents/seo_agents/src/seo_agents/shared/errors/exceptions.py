"""Exception types shared across packages.

Each one subclasses the built-in exception the code raised before it existed (ValueError or RuntimeError), so
existing `except ValueError` / `except RuntimeError` handlers and messages keep working unchanged.
"""

from seo_agents.utils.config import ConfigurationError  # noqa: F401 - defined in utils so setting readers raise it


class InvalidInputError(ValueError):
    """A caller-supplied value (CLI argument, path, stage name, branch name) failed verification."""


class PreconditionError(RuntimeError):
    """The inputs are valid but the state is not safe to continue (nothing to publish, protected branch, ...)."""


class CommandFailedError(RuntimeError):
    """A shell command (Docker, git, gh, pip) exited non-zero. `result` is its CommandResult, when there is one."""

    def __init__(self, message, result=None):
        super().__init__(message)
        self.result = result
