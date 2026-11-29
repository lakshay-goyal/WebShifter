"""Verification layer: precondition checks pulled out of the code that does the work.

Files, in reading order:
    environment_verifier.py  EnvironmentVerifier: required variables, provider credentials, positive-int settings
    input_verifier.py        InputVerifier: reports folder (site model present), choices, repository-relative paths

A verifier either returns quietly (or returns the verified value) or raises an error from seo_agents/shared/errors/
(InvalidInputError, ConfigurationError, PreconditionError). The CLI boundary decides how that error is shown.
Domain rules (report contracts, SEO checks, LLM answer validation) stay in their feature packages.

Like shared/config/ and shared/workflow_support/, this package never imports a feature package or
external_service_clients.
"""

from seo_agents.shared.precondition_verifiers.environment_verifier import EnvironmentVerifier
from seo_agents.shared.precondition_verifiers.input_verifier import InputVerifier

__all__ = ["EnvironmentVerifier", "InputVerifier"]
