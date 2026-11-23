---
title: "Backups Policy service"
type: "reference"
updated: "2026-11-08"
status: "repository-observation"
summary: "Configuration-only backup policy consumed by infrastructure/scripts/backup.sh, the deployment runbook and external schedulers. Contains no PHP."
sources: ["backups"]
repo_paths: ["modules/backups/module.json", "modules/backups/README.md"]
tags: ["wordpress", "05-services"]
api_versions: []
---

# Backups Policy service

## Responsibility and activation

Configuration-only backup policy consumed by infrastructure/scripts/backup.sh, the deployment runbook and external schedulers. Contains no PHP.

Type: `config`; version: `1.0.0`. Baseline selection: **not selected**. Runtime manifest default `enabled`: `true`. Selection, resolved enabled value, installed plugin, external credentials, and runtime verification are separate gates.

Hard module dependencies: `core`. WordPress plugin dependencies: none. Composer declarations: none.

## Settings contract

These are **manifest defaults**, not resolved client/environment values. Inspect `bun run agency show backups` and the selected composition. Environment priority requires the actual reader to call `agency_setting()`/`agency_env()`.

| Key | Type | Default | Constraints / env | Purpose |
|---|---|---|---|---|
| `enabled` | boolean | `true` |  | Whether the deployment should schedule and monitor backups. This is a declaration for infrastructure, not a PHP switch. |
| `schedule` | string | `"daily"` | enum=["hourly", "twicedaily", "daily", "weekly"] | Cadence the runbook maps to cron, systemd or a platform scheduler. |
| `retention_days` | integer | `14` | minimum=1 | How long local and remote backup artifacts are kept before deletion or lifecycle expiry. |
| `include_uploads` | boolean | `true` |  | Include the WordPress uploads directory in the archive. Disabling it requires a separate media backup. |
| `destination` | string | `"local"` | enum=["local", "s3", "remote"] | Where artifacts are stored after the local run: local disk, an S3-compatible bucket or a remote host. |
| `s3_bucket` | string | `""` |  | Bucket used when destination is s3, for example s3://agency-backups/atelier-store/. |
| `s3_prefix` | string | `"backups/"` |  | Key prefix inside the bucket. Keep one prefix per client/site. |
| `notify_email` | string | `""` |  | Address alerted when a scheduled backup fails or retention cleanup removes artifacts. |

## Presets

- `default`: Default; overrides `{}`.

## Cross-service consequences

Configuration-only policy: the backup script/scheduler wrapper must implement schedule, retention, off-host copies, alerts, and restore. See [[08-Operations/Backups Recovery and Migration]] and [[02-Architecture/Service Map]].

## Verification specific to this service

Inspect timer and artifacts, then restore DB/uploads to an isolated environment. Do not infer recovery from a successful archive. These are required checks for future behavior changes; creating this page does not claim they were run.

## Operator reference from the repository README

The following operational details are compiled from this module's README at the captured baseline. Current PHP is authoritative if they disagree; record conflicts in [[01-Repository/Consistency Register]].

This is a **configuration-only** block: `"type": "config"` and `"entry": ""`.
It declares the backup policy for a client; it installs no PHP, registers no
WordPress cron events and does nothing at runtime. The policy is consumed by
`infrastructure/scripts/backup.sh`, the deployment runbook and the platform
scheduler. Keeping it declarative means backups survive WordPress/PHP failures
and do not depend on wp-cron traffic.

## What `backup.sh` does

```bash
infrastructure/scripts/backup.sh
```

- exports the database with `wp db export --add-drop-table` through Docker and
  gzips it to `db-YYYYmmdd-HHMMSS.sql.gz`;
- archives `wordpress/site/web/app/uploads` to
  `uploads-YYYYmmdd-HHMMSS.tar.gz`;
- writes both into `$BACKUP_DIR` (default
  `infrastructure/backup/artifacts`);
- relies on the stack being up (`docker compose exec`).

It does **not** read this manifest directly and does not prune or upload by
itself. Wrap it in the scheduler/runbook so the declared policy is actually
enforced. When `include_uploads` is `false`, replace the archive step with the
site's media backup; never leave uploads unbacked up by accident.

## Schedule examples

Map `schedule` to the platform scheduler:

| Policy | cron | systemd `OnCalendar` |
| --- | --- | --- |
| `hourly` | `0 * * * *` | `*-*-* *:00:00` |
| `twicedaily` | `0 2,14 * * *` | `*-*-* 02,14:00:00` |
| `daily` | `15 2 * * *` | `*-*-* 02:15:00` |
| `weekly` | `30 2 * * 0` | `Sun *-*-* 02:30:00` |

Cron example:

```cron
15 2 * * * cd /srv/atelier-store && BACKUP_DIR=/var/backups/atelier-store ./infrastructure/scripts/backup.sh >> /var/log/atelier-backup.log 2>&1
```

Systemd timer:

```ini
# /etc/systemd/system/atelier-backup.service
[Unit]
Description=Atelier Store backup
After=docker.service

[Service]
Type=oneshot
WorkingDirectory=/srv/atelier-store
Environment=BACKUP_DIR=/var/backups/atelier-store
ExecStart=/srv/atelier-store/infrastructure/scripts/backup.sh
```

```ini
# /etc/systemd/system/atelier-backup.timer
[Unit]
Description=Daily Atelier Store backup

[Timer]
OnCalendar=*-*-* 02:15:00
Persistent=true

[Install]
WantedBy=timers.target
```

Use `Persistent=true` (or an equivalent catch-up mechanism) so missed runs are
not silently skipped. Run `systemctl daemon-reload && systemctl enable --now
atelier-backup.timer`.

## Retention

Retention is policy, not magic. Local cleanup example, scoped to this site's
artifact names:

```bash
find /var/backups/atelier-store -maxdepth 1 -type f \
  \( -name 'db-*.sql.gz' -o -name 'uploads-*.tar.gz' \) \
  -mtime +14 -print -delete
```

Test the `find` expression without `-delete` first. Keep at least one recent
backup plus the last backup of each month if the client's recovery point
objective requires it. `retention_days` must be at least as long as the longest
restore-relevant window and consistent with the privacy policy (old backups may
contain data that has since been anonymised; see the `privacy` block).

## Off-site destination

### S3

`destination: s3` expects the bucket in `s3_bucket` and keys under `s3_prefix`.
Use versioning, SSE-KMS (or SSE-S3), bucket policy restricted to the backup role
and Object Lock if required:

```bash
aws s3 sync /var/backups/atelier-store \
  "s3://agency-backups/atelier-store/backups/" \
  --storage-class STANDARD_IA \
  --sse aws:kms \
  --exact-timestamps
```

Also prune old S3 objects after local retention, or use a lifecycle rule.
Example (adjust IDs; this is not applied by the block):

```json
{
  "Rules": [
    {
      "ID": "expire-daily-backups",
      "Status": "Enabled",
      "Filter": { "Prefix": "atelier-store/backups/" },
      "Expiration": { "Days": 14 },
      "NoncurrentVersionExpiration": { "NoncurrentDays": 7 },
      "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 }
    }
  ]
}
```

Lifecycle expiry must be longer than `retention_days` if you want an overlap
window for restore drills. Enable bucket versioning; a delete without versioning
is not a backup strategy.

### Remote

`destination: remote` means an rsync/rclone target documented in the runbook
(another host, NAS or object store). Use SSH keys or short-lived credentials,
encrypt at rest, and verify the remote copy independently. Never make the remote
target the only copy on the same provider/region as the site.

## Failure notification

`notify_email` is the intended alert recipient. The script exits non-zero on
failure; wire it to mail, PagerDuty, Healthchecks or your monitor:

```bash
if ! ./infrastructure/scripts/backup.sh; then
  printf 'Backup failed on %s\n' "$(hostname)" | mail -s 'BACKUP FAILED: atelier-store' ops@example.test
fi
```

Alert on **missing success**, not only on non-zero exit: a scheduler that never
runs produces no failure. Send a heartbeat after a successful upload and alert
when it is late. Run one restore drill per quarter and record the result.

## Restore drill

Never rehearse against production. Use a disposable environment and the
credentials from the secret manager.

1. Pick a backup set and verify checksums/`gzip -t` before restoring.
2. Provision a clean WordPress stack at the same or newer version.
3. Import the database: `gunzip -c db-...sql.gz | wp db import -`.
4. Extract uploads into `wordpress/site/web/app/uploads`.
5. Update `home`/`siteurl` only in the drill environment; never leak production
   URLs or mail.
6. Check login, homepage, a product/checkout path (if commerce), the health
   endpoint, and a sample media file.
7. Record restore time, data loss window (RPO), issues and owner. Fix the
   runbook, not just the drill.
8. Destroy the drill environment and any temporary database dumps.

A backup is unproven until a restore drill succeeds. Keep the drill log with the
deployment runbook.

## Operational checklist

- [ ] Scheduler is external to WordPress and has catch-up enabled.
- [ ] `BACKUP_DIR` is on durable disk with enough free space for two sets.
- [ ] Database and uploads use the same run timestamp (or a documented order).
- [ ] Off-site copy is in a different failure domain and encrypted.
- [ ] Retention cleanup and S3 lifecycle agree with `retention_days`.
- [ ] Failure and missed-run alerts reach `notify_email`.
- [ ] Secrets are in a secret manager, not in `agency.config.json` or the repo.
- [ ] A restore drill has run in the last quarter.
- [ ] Backup retention is consistent with the privacy/anonymisation policy.

## Official sources

- [backups](https://developer.wordpress.org/advanced-administration/security/backup/) · [[90-Sources/backups]]

## Repository evidence

- [modules/backups/module.json](<../../modules/backups/module.json>)
- [modules/backups/README.md](<../../modules/backups/README.md>)
