# Embedded admin: supported single-replica deployment

Build from the repository root, retaining the workspace graph and pinned Bun lock:

```sh
docker build -f apps/admin/Dockerfile -t agency-admin:client .
docker volume create client-admin-data
docker run --name client-admin --mount source=client-admin-data,target=/data \
  --env-file /secure/client-admin.env -p 127.0.0.1:3000:3000 agency-admin:client
```

The external env file supplies SHOPIFY_API_KEY, SHOPIFY_API_SECRET, SHOPIFY_APP_URL (HTTPS behind a trusted reverse proxy), SCOPES and `DATABASE_URL=file:/data/admin.sqlite`. The image uses Node24, Bun1.3.14, Prisma tooling and migrations, runs as the node user, and declares `/data` as a volume. A new Docker volume inherits its initial directory ownership. On other hosts pre-provision a writable directory for UID1000. Health-check the login screen and authenticated app in staging before switching traffic.

SQLite is supported only with one application replica and a local durable volume. Do not use ephemeral container storage or horizontal replicas sharing a SQLite file. Scale-out requires a separately reviewed database provider/schema migration. The environment now actually selects the database path; an env value cannot change the Prisma provider from SQLite.

## Backup and restore

The image includes `scripts/database.py`, which uses SQLite's consistent backup API, verifies integrity, and creates owner-only files. It never overwrites an existing backup or target. Keep encrypted copies off-host with the client's retention policy; backup files contain access tokens and merchant session data. Do not put them under `context/` or commit them.

```sh
docker exec client-admin python3 scripts/database.py backup \
  --source /data/admin.sqlite --target /data/backup-2026-11-11.sqlite
```

Copy the completed snapshot to encrypted off-host storage using the deployment's approved mechanism. For a restore, stop the application, attach a NEW empty volume to a one-off container, stage the backup read-only, and run:

```sh
python3 scripts/database.py restore --source /backup/snapshot.sqlite --target /data/admin.sqlite
```

Start the same image against the restored volume; run migrations, verify session/login flows and settings readback, then move traffic. Preserve the old volume until acceptance. Restore does not overwrite a live DB or remove WAL files. Verify this procedure in staging; local regression fixtures test SQLite copy/restore/corruption/overwrite refusal, not the host's backup scheduler or off-host disaster recovery.

Privacy webhooks now log topic/shop only, never payload. Existing historic logs still need operator-controlled retention/deletion; changing source cannot erase previously collected logs. The built-in handlers have no custom customer business data store. Add explicit deletion/export handlers when introducing one.

The Flow scaffold points to an authenticated local endpoint and returns 422 for validation and runtime until real client business logic is implemented. It cannot report success for an unconfigured action; its listing/code presence is not useful automation. Do not activate it until retry/idempotency, role boundaries and actual destination effects are implemented and tested. Agent-service remains a health shell with validated AGENT_SERVICE_PORT; it is not a working assistant.

## Interrupted settings publications

The `SettingsWriteLock` migration creates a durable unique key per shop. Saves reject overlap with HTTP409; no automatic timeout can release a lock while its provider write might still run. If a process crashes, stop the app, back up the database, inspect the public/draft/previous entries and the lock, then use a one-off maintenance container:

```sh
python3 scripts/settings-locks.py --database /data/admin.sqlite
python3 scripts/settings-locks.py --database /data/admin.sqlite --shop client.myshopify.com --release --confirm-app-stopped
```

Start the application and reload the settings form before retrying. Do not delete a lock merely because a request is slow. Direct native-editor/other-app writes remain outside the app's serialization boundary; treat publication ownership explicitly when enabling those paths.

The root `.dockerignore` excludes private context, credentials/key material, package-manager auth files, database dumps, backups and private runtime directories. Prisma migration SQL is explicitly retained. This is defense in depth, not a secret classifier: build from the isolated scaffold and keep arbitrary private files out of its source tree.
