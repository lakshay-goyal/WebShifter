"""Transactional tenant-scoped records; a crashed possible send becomes an uncertain hold."""

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta
from hashlib import sha256
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from ..domain_models.pin_publication_models import (
    PinContentDraft,
    PublishingJobRecord,
    SelectedPinApproval,
)


class SqliteMarketingRecordRepository:
    def __init__(self, database_path: Path):
        database_path.parent.mkdir(parents=True, exist_ok=True)
        self._database_path = str(database_path)
        with self._connect() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS pin_drafts (
              tenant_id TEXT NOT NULL, draft_id TEXT NOT NULL, payload TEXT NOT NULL,
              PRIMARY KEY(tenant_id,draft_id));
            CREATE TABLE IF NOT EXISTS publishing_jobs (
              tenant_id TEXT NOT NULL, job_id TEXT NOT NULL, draft_id TEXT NOT NULL,
              content_key TEXT NOT NULL, approval TEXT NOT NULL, approval_hash TEXT NOT NULL,
              status TEXT NOT NULL, publish_at REAL NOT NULL, lease_until REAL,
              attempts INTEGER NOT NULL DEFAULT 0, provider_pin_id TEXT, detail TEXT,
              PRIMARY KEY(tenant_id,job_id), UNIQUE(tenant_id,draft_id));
            CREATE UNIQUE INDEX IF NOT EXISTS active_content_per_mode
              ON publishing_jobs(tenant_id,content_key)
              WHERE status IN ('queued','running','published','dry_run','uncertain');
            CREATE TABLE IF NOT EXISTS ai_call_budget (
              tenant_id TEXT NOT NULL, month TEXT NOT NULL, calls INTEGER NOT NULL,
              PRIMARY KEY(tenant_id,month));
            CREATE TABLE IF NOT EXISTS operation_audit (
              id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT NOT NULL,
              job_id TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL);
            """)

    @contextmanager
    def _connect(self):
        db = sqlite3.connect(self._database_path, timeout=30, isolation_level=None)
        db.row_factory = sqlite3.Row
        try:
            yield db
        finally:
            db.close()

    def save_pin_draft(self, draft: PinContentDraft) -> None:
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute(
                "SELECT payload FROM pin_drafts WHERE tenant_id=? AND draft_id=?",
                (draft.tenant_id, draft.draft_id),
            ).fetchone()
            if existing and existing["payload"] != draft.model_dump_json():
                raise ValueError("Drafts are immutable; create a new draft version")
            db.execute(
                "INSERT OR IGNORE INTO pin_drafts VALUES (?,?,?)",
                (draft.tenant_id, draft.draft_id, draft.model_dump_json()),
            )
            db.execute("COMMIT")

    def load_pin_draft(self, tenant_id: str, draft_id: str) -> PinContentDraft:
        with self._connect() as db:
            row = db.execute(
                "SELECT payload FROM pin_drafts WHERE tenant_id=? AND draft_id=?",
                (tenant_id, draft_id),
            ).fetchone()
        if row is None:
            raise ValueError("Draft not found for tenant")
        return PinContentDraft.model_validate_json(row["payload"])

    def list_pin_drafts(self, tenant_id: str) -> list[PinContentDraft]:
        with self._connect() as db:
            return [
                PinContentDraft.model_validate_json(row[0])
                for row in db.execute(
                    "SELECT payload FROM pin_drafts WHERE tenant_id=? ORDER BY draft_id",
                    (tenant_id,),
                )
            ]

    @staticmethod
    def _calculate_duplicate_content_key(draft: PinContentDraft, mode: str) -> str:
        parsed = urlsplit(draft.destination_url)
        query = urlencode(
            [(key, value) for key, value in parse_qsl(parsed.query) if not key.startswith("utm_")]
        )
        canonical_url = urlunsplit(parsed._replace(query=query))
        content = [mode, draft.image_url, canonical_url]
        return sha256(json.dumps(content).encode()).hexdigest()

    def save_approved_publishing_job(self, approval: SelectedPinApproval) -> str:
        job_id = approval.calculate_approval_fingerprint()[:24]
        draft = self.load_pin_draft(approval.tenant_id, approval.draft.draft_id)
        if draft != approval.draft or approval.tenant_id != draft.tenant_id:
            raise ValueError("Approval does not match immutable tenant draft")
        with self._connect() as db:
            try:
                db.execute(
                    "INSERT INTO publishing_jobs (tenant_id,job_id,draft_id,content_key,approval,approval_hash,status,publish_at) VALUES (?,?,?,?,?,?,?,?)",
                    (
                        approval.tenant_id,
                        job_id,
                        draft.draft_id,
                        self._calculate_duplicate_content_key(draft, approval.mode),
                        approval.model_dump_json(),
                        approval.calculate_approval_fingerprint(),
                        "queued",
                        approval.publish_at.timestamp(),
                    ),
                )
            except sqlite3.IntegrityError:
                existing = db.execute(
                    "SELECT approval_hash FROM publishing_jobs WHERE tenant_id=? AND job_id=?",
                    (approval.tenant_id, job_id),
                ).fetchone()
                if not existing or existing[0] != approval.calculate_approval_fingerprint():
                    raise ValueError(
                        "This draft or exact content already has a publication job"
                    ) from None
        return job_id

    def claim_next_due_job(self, tenant_id: str, now: datetime) -> PublishingJobRecord | None:
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute(
                "UPDATE publishing_jobs SET status='uncertain',detail='Worker lease expired; reconcile before any new submission' WHERE tenant_id=? AND status='running' AND lease_until<=?",
                (tenant_id, now.timestamp()),
            )
            row = db.execute(
                "SELECT * FROM publishing_jobs WHERE tenant_id=? AND status='queued' AND publish_at<=? ORDER BY publish_at,job_id LIMIT 1",
                (tenant_id, now.timestamp()),
            ).fetchone()
            if row is None:
                db.execute("COMMIT")
                return None
            db.execute(
                "UPDATE publishing_jobs SET status='running',lease_until=?,attempts=attempts+1 WHERE tenant_id=? AND job_id=?",
                ((now + timedelta(minutes=5)).timestamp(), tenant_id, row["job_id"]),
            )
            db.execute("COMMIT")
        return PublishingJobRecord(
            tenant_id=tenant_id,
            job_id=row["job_id"],
            approval=SelectedPinApproval.model_validate_json(row["approval"]),
            approval_fingerprint=row["approval_hash"],
            status="running",
            attempts=row["attempts"] + 1,
        )

    def finish_publishing_job(
        self,
        tenant_id: str,
        job_id: str,
        status: str,
        detail: str,
        provider_pin_id: str | None = None,
    ) -> None:
        if status not in {"published", "dry_run", "blocked", "uncertain", "rate_limited"}:
            raise ValueError("Invalid terminal job status")
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT status FROM publishing_jobs WHERE tenant_id=? AND job_id=?",
                (tenant_id, job_id),
            ).fetchone()
            if row is None or row[0] != "running":
                raise ValueError("Only claimed jobs can finish")
            db.execute(
                "UPDATE publishing_jobs SET status=?,detail=?,provider_pin_id=?,lease_until=NULL WHERE tenant_id=? AND job_id=?",
                (status, detail, provider_pin_id, tenant_id, job_id),
            )
            db.execute(
                "INSERT INTO operation_audit(tenant_id,job_id,action,detail) VALUES (?,?,?,?)",
                (tenant_id, job_id, status, detail),
            )
            db.execute("COMMIT")

    def list_publishing_jobs(self, tenant_id: str) -> list[dict]:
        with self._connect() as db:
            rows = db.execute(
                "SELECT job_id,draft_id,status,attempts,provider_pin_id,detail FROM publishing_jobs WHERE tenant_id=? ORDER BY job_id",
                (tenant_id,),
            )
            return [dict(row) for row in rows]

    def reconcile_uncertain_job(
        self, tenant_id: str, job_id: str, provider_pin_id: str, actor: str
    ) -> None:
        if not provider_pin_id.isdigit() or not actor.strip():
            raise ValueError("Confirmed Pinterest pin ID and reviewer are required")
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            result = db.execute(
                "UPDATE publishing_jobs SET status='published',provider_pin_id=?,detail='Manually reconciled accepted publication' WHERE tenant_id=? AND job_id=? AND status='uncertain'",
                (provider_pin_id, tenant_id, job_id),
            )
            if result.rowcount != 1:
                raise ValueError("An uncertain tenant job is required")
            db.execute(
                "INSERT INTO operation_audit(tenant_id,job_id,action,detail) VALUES (?,?,?,?)",
                (tenant_id, job_id, "manual_reconciliation", actor),
            )
            db.execute("COMMIT")

    def reserve_ai_call(self, tenant_id: str, month: str, allowance: int) -> None:
        with self._connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("INSERT OR IGNORE INTO ai_call_budget VALUES (?,?,0)", (tenant_id, month))
            result = db.execute(
                "UPDATE ai_call_budget SET calls=calls+1 WHERE tenant_id=? AND month=? AND calls<?",
                (tenant_id, month, allowance),
            )
            if result.rowcount != 1:
                raise ValueError("Tenant monthly AI request allowance exhausted")
            db.execute("COMMIT")
