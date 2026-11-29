"""Input checks: the reports folder given to the stage CLIs, choices, captured source, repository-relative paths."""

from seo_agents.shared.errors.exceptions import InvalidInputError

class InputVerifier:
    """Checks on values handed to the stages from outside (command line, report folders, extra file paths)."""

    def verify_site_model_dir(self, model_dir, root):
        """A reports folder handed to keyword research / on-page must hold a site model (index.json).
        FileNotFoundError, as before, so callers that catch it keep working."""
        if not (model_dir / 'index.json').exists():
            raise FileNotFoundError('No site model index.json under ' + str(root))

    def verify_choice(self, value, choices, message, error=InvalidInputError):
        """Raise `error(message)` unless `value` is one of `choices`."""
        if value not in choices:
            raise error(message)

    def verify_source_captured(self, snapshot):
        """An LLM extractor needs at least one captured text file from the repository snapshot."""
        if not snapshot['files']:
            raise ValueError('No captured textual source; inspect inventory before generating an extractor')

    def verify_relative_path(self, relative):
        """`relative` when it stays inside the repository (not absolute, no '..', no NUL)."""
        if not relative or relative.startswith("/") or ".." in relative.split("/") or "\0" in relative:
            raise InvalidInputError("extra file path must stay inside the repository: " + repr(relative))
        return relative
