"""Integration options."""

from __future__ import annotations

from enum import Enum


class WorkflowExecutionRoute(str, Enum):
    """Where workflow logic executes, independently of the store and delivery provider."""

    MANAGED_RUNTIME = "MANAGED_RUNTIME"
    SHOPIFY_NATIVE = "SHOPIFY_NATIVE"
    STORE_PLUGIN = "STORE_PLUGIN"


class WhatsAppDeliveryProvider(str, Enum):
    """The external service that submits WhatsApp messages."""

    META_CLOUD_API = "META_CLOUD_API"
    SHOPIFY_MESSAGING = "SHOPIFY_MESSAGING"


class CommercePlatform(str, Enum):
    """The store platform that supplies products, customers and orders."""

    SHOPIFY = "SHOPIFY"
    WOOCOMMERCE = "WOOCOMMERCE"
    CUSTOM = "CUSTOM"
