"""Give each HTTP request a trace identifier and reject oversized request bodies."""

from uuid import uuid4

from fastapi import Request
from fastapi.responses import JSONResponse


async def attach_correlation_id_and_limit_request_size(request: Request, call_next):
    """Attach a generated identifier without trusting caller-supplied trace data."""
    request.state.correlation_id = str(uuid4())
    length = request.headers.get("content-length")
    if length and (not length.isdigit() or int(length) > 1_048_576):
        return JSONResponse(status_code=413, content={"error": "payload_too_large"})
    response = await call_next(request)
    response.headers["X-Correlation-ID"] = request.state.correlation_id
    return response
