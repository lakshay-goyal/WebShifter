"""Tenant-qualified immutable approvals and durable launch publication claims."""

import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.domain_models.pinterest_launch_models import (
    PinDraft,
    PinPublicationApproval,
    PublicationOutcome,
)


class SqlitePinPublicationRepository:
    def __init__(self, database_path: Path):
        self.database_path = database_path
        database_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute("""CREATE TABLE IF NOT EXISTS pin_publications (
                tenant_id TEXT NOT NULL, pin_id TEXT NOT NULL, draft_json TEXT NOT NULL,
                approval_json TEXT, state TEXT NOT NULL DEFAULT 'draft',
                attempted_at TEXT, outcome_json TEXT,
                PRIMARY KEY (tenant_id, pin_id))""")
            connection.execute("""CREATE TABLE IF NOT EXISTS publication_media_reservations (
                tenant_id TEXT NOT NULL, media_digest TEXT NOT NULL, mode TEXT NOT NULL,
                pin_id TEXT NOT NULL, PRIMARY KEY (tenant_id, media_digest, mode))""")

    def _connect(self):
        connection = sqlite3.connect(self.database_path, timeout=15)
        connection.row_factory = sqlite3.Row
        return connection

    def save_pin_drafts(self, drafts: list[PinDraft]) -> None:
        with self._connect() as connection:
            for draft in drafts:
                existing = connection.execute(
                    "SELECT draft_json FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                    (draft.tenant_id, draft.pin_id),
                ).fetchone()
                encoded = draft.model_dump_json()
                if existing and existing["draft_json"] != encoded:
                    raise ValueError("Existing draft identity cannot be overwritten")
                connection.execute(
                    "INSERT OR IGNORE INTO pin_publications (tenant_id,pin_id,draft_json) "
                    "VALUES (?,?,?)",
                    (draft.tenant_id, draft.pin_id, encoded),
                )

    def get_pin_draft(self, tenant_id: str, pin_id: str) -> PinDraft:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT draft_json FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                (tenant_id, pin_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown Pin in this tenant")
            return PinDraft.model_validate_json(row["draft_json"])

    def save_selected_pin_approval(self, approval: PinPublicationApproval) -> None:
        with self._connect() as connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                "SELECT draft_json FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                (approval.tenant_id, approval.pin_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown Pin in this tenant")
            draft = PinDraft.model_validate_json(row["draft_json"])
            parsed = urlsplit(draft.destination_url)
            canonical_destination = urlunsplit(
                parsed._replace(
                    query=urlencode(
                        sorted(
                            (key, value)
                            for key, value in parse_qsl(parsed.query)
                            if not key.lower().startswith("utm_")
                        )
                    ),
                    fragment="",
                )
            )
            media_digest = calculate_record_digest(
                {
                    "image": draft.image_url,
                    "destination": canonical_destination,
                }
            )
            try:
                connection.execute(
                    "INSERT INTO publication_media_reservations VALUES (?,?,?,?)",
                    (approval.tenant_id, media_digest, approval.mode, approval.pin_id),
                )
            except sqlite3.IntegrityError as error:
                raise ValueError(
                    "Same media and destination were already selected in this mode"
                ) from error
            cursor = connection.execute(
                "UPDATE pin_publications SET approval_json=?,state='approved' "
                "WHERE tenant_id=? AND pin_id=? AND state='draft' AND approval_json IS NULL",
                (approval.model_dump_json(), approval.tenant_id, approval.pin_id),
            )
            if cursor.rowcount != 1:
                raise ValueError("Pin has no mutable draft; its approval cannot be replaced")

    def claim_selected_pin(
        self, tenant_id: str, pin_id: str, now: datetime
    ) -> tuple[PinDraft, PinPublicationApproval]:
        connection = self._connect()
        try:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                "SELECT * FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                (tenant_id, pin_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown Pin in this tenant")
            if row["state"] == "running" and datetime.fromisoformat(
                row["attempted_at"]
            ) < now - timedelta(minutes=10):
                outcome = PublicationOutcome(
                    status="uncertain", message="Worker interrupted; reconcile before any retry."
                )
                connection.execute(
                    "UPDATE pin_publications SET state='uncertain',outcome_json=? "
                    "WHERE tenant_id=? AND pin_id=?",
                    (outcome.model_dump_json(), tenant_id, pin_id),
                )
                connection.commit()
                raise ValueError("Previous publication interrupted; outcome is uncertain")
            if row["state"] != "approved":
                raise ValueError(f"Pin cannot be submitted from state: {row['state']}")
            approval = PinPublicationApproval.model_validate_json(row["approval_json"])
            if not approval.scheduled_at <= now < approval.expires_at:
                raise ValueError("Pin is not due or its approval expired")
            connection.execute(
                "UPDATE pin_publications SET state='running',attempted_at=? "
                "WHERE tenant_id=? AND pin_id=?",
                (now.isoformat(), tenant_id, pin_id),
            )
            connection.commit()
            return PinDraft.model_validate_json(row["draft_json"]), approval
        finally:
            connection.close()

    def record_publication_outcome(self, tenant_id, pin_id, outcome):
        with self._connect() as connection:
            cursor = connection.execute(
                "UPDATE pin_publications SET state=?,outcome_json=? "
                "WHERE tenant_id=? AND pin_id=? AND state='running'",
                (outcome.status, outcome.model_dump_json(), tenant_id, pin_id),
            )
            if cursor.rowcount != 1:
                raise ValueError("Publication claim is no longer active")

    def read_publication_status(self, tenant_id: str, pin_id: str) -> dict:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT state,approval_json,outcome_json FROM pin_publications "
                "WHERE tenant_id=? AND pin_id=?",
                (tenant_id, pin_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown Pin in this tenant")
            return dict(row)

    def reconcile_uncertain_publication(
        self, tenant_id: str, pin_id: str, provider_pin_id: str, evidence_reference: str
    ) -> None:
        if not provider_pin_id.isdigit() or not evidence_reference.strip():
            raise ValueError(
                "Reconciliation needs a verified provider Pin ID and evidence reference"
            )
        outcome = PublicationOutcome(
            status="published",
            provider_pin_id=provider_pin_id,
            message=f"Operator reconciled platform publication: {evidence_reference[:300]}",
        )
        with self._connect() as connection:
            cursor = connection.execute(
                "UPDATE pin_publications SET state='published',outcome_json=? "
                "WHERE tenant_id=? AND pin_id=? AND state='uncertain'",
                (outcome.model_dump_json(), tenant_id, pin_id),
            )
            if cursor.rowcount != 1:
                raise ValueError("Only an uncertain publication can be reconciled")
