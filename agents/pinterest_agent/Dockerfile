# Pinterest agent: API (uvicorn, one worker) and scheduler share this image.
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"

COPY --from=ghcr.io/astral-sh/uv:0.8 /uv /usr/local/bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --frozen --no-dev --no-install-project
COPY src ./src
RUN uv sync --frozen --no-dev \
    && useradd --system --uid 10001 --home-dir /app pinterest \
    && mkdir -p /data /config \
    && chown -R pinterest:pinterest /data

USER pinterest
# /config holds service-connections.json and tenant configs (read-only mount).
# /data holds SQLite state, OAuth store, handoff artefacts and creatives (persistent volume).
VOLUME ["/data"]
EXPOSE 8093

HEALTHCHECK --interval=60s --timeout=10s --start-period=20s --retries=3 \
    CMD python -c "import sys,urllib.request; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8093/health', timeout=8).status == 200 else 1)"

CMD ["pinterest-launch-api", "--connections", "/config/service-connections.json", "--host", "0.0.0.0", "--port", "8093"]
