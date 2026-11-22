"""Service error responses."""

from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse

from whatsapp_agent_premium.data_models.application_exceptions import (
    PremiumServiceError,
)


class ServiceExceptionResponseMapper:
    @staticmethod
    async def render_expected_service_error(request: Request, error: PremiumServiceError):
        return JSONResponse(
            status_code=error.status_code,
            content={
                "error": error.code,
                "detail": str(error),
                "correlation_id": getattr(request.state, "correlation_id", None),
            },
        )
