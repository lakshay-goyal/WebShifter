"""Environment credentials."""

from __future__ import annotations

import os

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
)


class EnvironmentCredentialReader:
    """Read server-only secrets from configured environment variable names."""

    def get_environment_secret(self, reference: str) -> str:
        """Read the named environment secret or fail clearly; never return it through a public API."""
        value = os.environ.get(reference)
        if not value:
            raise ConfigurationError(f"Missing environment credential: {reference}")
        return value
