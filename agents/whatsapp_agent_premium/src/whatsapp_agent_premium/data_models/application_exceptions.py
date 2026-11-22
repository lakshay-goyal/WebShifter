"""Application exceptions."""

from __future__ import annotations


class PremiumServiceError(Exception):
    code = "premium_error"
    status_code = 400


class ConfigurationError(PremiumServiceError):
    code = "configuration_error"


class UnsupportedExecutionRouteError(PremiumServiceError):
    code = "unsupported_route"
    status_code = 409


class DataCollectionError(PremiumServiceError):
    code = "source_error"
    status_code = 502


class MessagePolicyViolationError(PremiumServiceError):
    code = "policy_blocked"
    status_code = 409


class TenantRecordNotFoundError(PremiumServiceError):
    code = "not_found"
    status_code = 404


class OperationConflictError(PremiumServiceError):
    code = "conflict"
    status_code = 409


class AuthenticationFailedError(PremiumServiceError):
    code = "unauthorized"
    status_code = 401
