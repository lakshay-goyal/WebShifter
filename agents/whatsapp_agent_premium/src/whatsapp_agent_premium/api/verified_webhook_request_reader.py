"""Verified webhook request reader."""

from __future__ import annotations

import json

from fastapi import HTTPException, Request


async def read_bounded_and_verified_json_request(
    request: Request, max_bytes=1_048_576, verify=None
):
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > max_bytes:
            raise HTTPException(413, "Payload too large")
    if verify:
        verify(bytes(data))
    try:
        parsed = json.loads(data)
        if not isinstance(parsed, dict):
            raise TypeError("Object required")
        return bytes(data), parsed
    except (TypeError, ValueError, UnicodeDecodeError):
        raise HTTPException(400, "Invalid JSON object") from None
