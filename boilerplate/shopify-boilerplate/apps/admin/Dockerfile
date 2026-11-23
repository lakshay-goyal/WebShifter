# Build from the repository root: docker build -f apps/admin/Dockerfile .
FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates python3 && rm -rf /var/lib/apt/lists/*
COPY --from=oven/bun:1.3.14 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
RUN cd apps/admin && DATABASE_URL=file:/tmp/build.sqlite bun x prisma generate && bun run build
ENV NODE_ENV=production
ENV DATABASE_URL=file:/data/admin.sqlite
WORKDIR /app/apps/admin
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
USER node
EXPOSE 3000
# SQLite is supported only on one replica with a durable /data volume.
CMD ["sh", "-c", "bun x prisma migrate deploy && bun run start"]
