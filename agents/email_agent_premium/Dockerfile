FROM ghcr.io/astral-sh/uv:0.12.20 AS uv
FROM python:3.12-slim
COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock README.md ./
COPY src ./src
RUN uv sync --frozen --no-dev
RUN useradd --create-home --uid 10001 premium && mkdir /app/var && chown premium /app/var
USER premium
EXPOSE 8787
ENTRYPOINT ["/app/.venv/bin/email-premium", "--config", "/config/config.json"]
CMD ["serve", "--host", "0.0.0.0", "--port", "8787"]
