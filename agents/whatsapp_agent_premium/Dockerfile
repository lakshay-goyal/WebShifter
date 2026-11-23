FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml README.md ./
COPY src ./src
COPY deploy/requirements.lock ./requirements.lock
RUN pip install --no-cache-dir --require-hashes -r requirements.lock && pip install --no-cache-dir --no-deps .
COPY examples ./examples
COPY deploy ./deploy
EXPOSE 8080
CMD ["whatsapp-premium", "--config", "/app/config/production.json", "serve", "--host", "0.0.0.0", "--port", "8080"]
