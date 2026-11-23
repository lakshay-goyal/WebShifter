"""Source factory."""

from __future__ import annotations

from collections.abc import Callable
from typing import ClassVar

import httpx

from whatsapp_agent_premium.application.environment_credentials import EnvironmentCredentialReader
from whatsapp_agent_premium.application.settings_models import DataSourceSettings
from whatsapp_agent_premium.data_models.application_exceptions import ConfigurationError
from whatsapp_agent_premium.data_models.service_interfaces import ClientDataSource
from whatsapp_agent_premium.data_sources.https_feed_data_source import (
    AuthenticatedHttpsClientDataSource,
)
from whatsapp_agent_premium.data_sources.json_file_data_source import JsonFileClientDataSource
from whatsapp_agent_premium.data_sources.plugin_conversation_exports import (
    PluginConversationExportDataSource,
)
from whatsapp_agent_premium.data_sources.premium_plugin_feed import PremiumPluginFeedDataSource
from whatsapp_agent_premium.data_sources.shopify_commerce_data_source import (
    ShopifyCommerceDataSource,
)


class ClientDataSourceFactory:
    """Register new builders; each accepts options, credentials and optional HTTP client."""

    _builders: ClassVar[dict[str, Callable]] = {}

    @classmethod
    def register_data_source_builder(cls, name: str, builder: Callable):
        """Register the constructor used for a named read-only source type."""
        if name in cls._builders:
            raise ConfigurationError("Source builder already registered")
        cls._builders[name] = builder

    @classmethod
    def create_client_data_source(
        cls,
        config: DataSourceSettings,
        credentials: EnvironmentCredentialReader,
        client: httpx.Client | None = None,
    ) -> ClientDataSource:
        """Build a source from validated settings, credential references and an optional HTTP test client."""
        builder = cls._builders.get(config.kind)
        if builder is None:
            raise ConfigurationError(f"Unsupported source kind: {config.kind}")
        try:
            return builder(config.options, credentials, client)
        except (KeyError, TypeError, ValueError):
            raise ConfigurationError("Source configuration missing required options") from None


ClientDataSourceFactory.register_data_source_builder(
    "json", lambda options, credentials, http_client: JsonFileClientDataSource(options["path"])
)


ClientDataSourceFactory.register_data_source_builder(
    "https",
    lambda options, credentials, http_client: AuthenticatedHttpsClientDataSource(
        options["url"],
        credentials.get_environment_secret(options["token_env"]),
        int(options.get("max_pages", 100)),
        http_client,
    ),
)


ClientDataSourceFactory.register_data_source_builder(
    "shopify",
    lambda options, credentials, http_client: ShopifyCommerceDataSource(
        options,
        credentials.get_environment_secret(options.get("token_env", "SHOPIFY_ADMIN_TOKEN")),
        http_client,
    ),
)


ClientDataSourceFactory.register_data_source_builder(
    "plugin_export",
    lambda options, credentials, http_client: PluginConversationExportDataSource(
        options["paths"], options["tenant_id"]
    ),
)

ClientDataSourceFactory.register_data_source_builder(
    "premium_plugin",
    lambda options, credentials, http_client: PremiumPluginFeedDataSource(
        options["url"],
        credentials.get_environment_secret(options["token_env"]),
        options["account_key"],
        int(options.get("max_pages", 1000)),
        http_client,
    ),
)
