"""Tenant-qualified immutable approvals and durable launch publication claims.

State machine (``pin_publications.state``)::

    draft -> approved -> running -> published | dry_run | uncertain
                                 -> rate_limited (retryable; next_attempt_at) -> running ...
                                 -> rejected   (reservation released)
    approved | rate_limited -> expired        (approval window lapsed; reservation released)
    draft | approved | rate_limited -> stale  (product changed; reservation released)
    rejected | expired -> approved            (a fresh exact approval; history retained)
    stale -> draft                            (re-prepared with identical current content)

A media/destination reservation prevents the same photo+link from being selected twice in a
mode. It is held while a publication may still happen or has happened (approved, running,
rate_limited, uncertain, published, dry_run) and released when the publication definitely
ended without posting, so the product can be re-drafted and published again.
"""

import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.domain_models.pinterest_launch_models import (
    PinDraft,
    PinPublicationApproval,
    PublicationOutcome,
)

RESERVATION_RELEASING_STATES = {"rejected", "expired", "stale"}
REAPPROVABLE_STATES = {"rejected", "expired"}
STALEABLE_STATES = ("draft", "approved", "rate_limited")


def canonical_destination(value: str) -> str:
    parsed = urlsplit(value)
    return urlunsplit(
        parsed._replace(
            query=urlencode(
                sorted(
                    (key, item)
                    for key, item in parse_qsl(parsed.query)
                    if not key.lower().startswith("utm_")
                )
            ),
            fragment="",
        )
    )


def media_reservation_digest(draft: PinDraft) -> str:
    identity = {
        "image": draft.image_url,
        "destination": canonical_destination(draft.destination_url),
    }
    if draft.creative_sha256:
        identity["creative"] = draft.creative_sha256
    return calculate_record_digest(identity)


class SqlitePinPublicationRepository:
    def __init__(self, database_path: Path):
        self.database_path = database_path
        database_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute("""CREATE TABLE IF NOT EXISTS pin_publications (
                tenant_id TEXT NOT NULL, pin_id TEXT NOT NULL, draft_json TEXT NOT NULL,
                approval_json TEXT, state TEXT NOT NULL DEFAULT 'draft',
                attempted_at TEXT, outcome_json TEXT,
                PRIMARY KEY (tenant_id, pin_id))""")
            connection.execute("""CREATE TABLE IF NOT EXISTS publication_media_reservations (
                tenant_id TEXT NOT NULL, media_digest TEXT NOT NULL, mode TEXT NOT NULL,
                pin_id TEXT NOT NULL, PRIMARY KEY (tenant_id, media_digest, mode))""")
            connection.execute("""CREATE TABLE IF NOT EXISTS live_pin_actions (
                tenant_id TEXT NOT NULL, action_id TEXT NOT NULL, pin_id TEXT NOT NULL,
                provider_pin_id TEXT NOT NULL, action TEXT NOT NULL, reason TEXT NOT NULL,
                payload_json TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL, applied_at TEXT, outcome_json TEXT,
                PRIMARY KEY (tenant_id, action_id))""")
            existing = {
                row["name"]
                for row in connection.execute("PRAGMA table_info(pin_publications)").fetchall()
            }
            for column, ddl in (
                ("attempt_count", "INTEGER NOT NULL DEFAULT 0"),
                ("next_attempt_at", "TEXT"),
                ("history_json", "TEXT NOT NULL DEFAULT '[]'"),
                ("updated_at", "TEXT"),
            ):
                if column not in existing:
                    connection.execute(f"ALTER TABLE pin_publications ADD COLUMN {column} {ddl}")

    def _connect(self):
        connection = sqlite3.connect(self.database_path, timeout=15)
        connection.row_factory = sqlite3.Row
        return connection

    @staticmethod
    def _release_reservation(connection, tenant_id: str, pin_id: str) -> None:
        connection.execute(
            "DELETE FROM publication_media_reservations WHERE tenant_id=? AND pin_id=?",
            (tenant_id, pin_id),
        )

    # Drafts -----------------------------------------------------------------------------

    def save_pin_drafts(self, drafts: list[PinDraft]) -> None:
        with closing(self._connect()) as connection, connection:
            for draft in drafts:
                existing = connection.execute(
                    "SELECT draft_json,state FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                    (draft.tenant_id, draft.pin_id),
                ).fetchone()
                if existing:
                    # Compare parsed records so newly added optional fields keep old identities.
                    if PinDraft.model_validate_json(existing["draft_json"]) != draft:
                        raise ValueError("Existing draft identity cannot be overwritten")
                    if existing["state"] == "stale":
                        self._archive_and_reset(connection, draft.tenant_id, draft.pin_id, "draft")
                    continue
                connection.execute(
                    "INSERT INTO pin_publications (tenant_id,pin_id,draft_json) VALUES (?,?,?)",
                    (draft.tenant_id, draft.pin_id, draft.model_dump_json()),
                )

    def _archive_and_reset(self, connection, tenant_id, pin_id, new_state, approval_json=None):
        row = connection.execute(
            "SELECT state,approval_json,outcome_json,history_json,attempt_count "
            "FROM pin_publications WHERE tenant_id=? AND pin_id=?",
            (tenant_id, pin_id),
        ).fetchone()
        history = json.loads(row["history_json"] or "[]")
        history.append(
            {
                "state": row["state"],
                "approval": json.loads(row["approval_json"]) if row["approval_json"] else None,
                "outcome": json.loads(row["outcome_json"]) if row["outcome_json"] else None,
                "attempt_count": row["attempt_count"],
            }
        )
        return connection.execute(
            "UPDATE pin_publications SET state=?,approval_json=?,outcome_json=NULL,"
            "attempt_count=0,next_attempt_at=NULL,attempted_at=NULL,history_json=? "
            "WHERE tenant_id=? AND pin_id=? AND state=?",
            (new_state, approval_json, json.dumps(history[-20:]), tenant_id, pin_id, row["state"]),
        )

    def get_pin_draft(self, tenant_id: str, pin_id: str) -> PinDraft:
        with closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT draft_json FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                (tenant_id, pin_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown Pin in this tenant")
            return PinDraft.model_validate_json(row["draft_json"])

    # Approval and claims ----------------------------------------------------------------

    def save_selected_pin_approval(self, approval: PinPublicationApproval) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                "SELECT draft_json,state,approval_json FROM pin_publications "
                "WHERE tenant_id=? AND pin_id=?",
                (approval.tenant_id, approval.pin_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown Pin in this tenant")
            draft = PinDraft.model_validate_json(row["draft_json"])
            try:
                connection.execute(
                    "INSERT INTO publication_media_reservations VALUES (?,?,?,?)",
                    (
                        approval.tenant_id,
                        media_reservation_digest(draft),
                        approval.mode,
                        approval.pin_id,
                    ),
                )
            except sqlite3.IntegrityError as error:
                raise ValueError(
                    "Same media and destination were already selected in this mode"
                ) from error
            if row["state"] == "draft" and row["approval_json"] is None:
                cursor = connection.execute(
                    "UPDATE pin_publications SET approval_json=?,state='approved' "
                    "WHERE tenant_id=? AND pin_id=? AND state='draft' AND approval_json IS NULL",
                    (approval.model_dump_json(), approval.tenant_id, approval.pin_id),
                )
            elif row["state"] in REAPPROVABLE_STATES:
                cursor = self._archive_and_reset(
                    connection,
                    approval.tenant_id,
                    approval.pin_id,
                    "approved",
                    approval.model_dump_json(),
                )
            else:
                cursor = None
            if cursor is None or cursor.rowcount != 1:
                raise ValueError("Pin has no mutable draft; its approval cannot be replaced")

    def claim_selected_pin(
        self, tenant_id: str, pin_id: str, now: datetime
    ) -> tuple[PinDraft, PinPublicationApproval]:
        with closing(self._connect()) as connection:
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
            if row["state"] not in ("approved", "rate_limited"):
                raise ValueError(f"Pin cannot be submitted from state: {row['state']}")
            approval = PinPublicationApproval.model_validate_json(row["approval_json"])
            if now >= approval.expires_at:
                self._mark_expired(connection, tenant_id, pin_id)
                connection.commit()
                raise ValueError("Pin approval expired; its media reservation was released")
            if now < approval.scheduled_at:
                raise ValueError("Pin is not due yet")
            if (
                row["state"] == "rate_limited"
                and row["next_attempt_at"]
                and now < datetime.fromisoformat(row["next_attempt_at"])
            ):
                raise ValueError(f"Pin is rate limited until {row['next_attempt_at']}")
            connection.execute(
                "UPDATE pin_publications SET state='running',attempted_at=? "
                "WHERE tenant_id=? AND pin_id=?",
                (now.isoformat(), tenant_id, pin_id),
            )
            connection.commit()
            return PinDraft.model_validate_json(row["draft_json"]), approval

    def _mark_expired(self, connection, tenant_id, pin_id):
        outcome = PublicationOutcome(
            status="expired", message="Approval window lapsed before publication."
        )
        connection.execute(
            "UPDATE pin_publications SET state='expired',outcome_json=?,next_attempt_at=NULL "
            "WHERE tenant_id=? AND pin_id=? AND state IN ('approved','rate_limited')",
            (outcome.model_dump_json(), tenant_id, pin_id),
        )
        self._release_reservation(connection, tenant_id, pin_id)

    def read_attempt_count(self, tenant_id: str, pin_id: str) -> int:
        with closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT attempt_count FROM pin_publications WHERE tenant_id=? AND pin_id=?",
                (tenant_id, pin_id),
            ).fetchone()
            return int(row["attempt_count"]) if row else 0

    def record_publication_outcome(self, tenant_id, pin_id, outcome: PublicationOutcome):
        with closing(self._connect()) as connection, connection:
            if outcome.status == "rate_limited":
                cursor = connection.execute(
                    "UPDATE pin_publications SET state='rate_limited',outcome_json=?,"
                    "attempt_count=attempt_count+1,next_attempt_at=? "
                    "WHERE tenant_id=? AND pin_id=? AND state='running'",
                    (
                        outcome.model_dump_json(),
                        outcome.next_attempt_at.isoformat() if outcome.next_attempt_at else None,
                        tenant_id,
                        pin_id,
                    ),
                )
            else:
                cursor = connection.execute(
                    "UPDATE pin_publications SET state=?,outcome_json=?,next_attempt_at=NULL "
                    "WHERE tenant_id=? AND pin_id=? AND state='running'",
                    (outcome.status, outcome.model_dump_json(), tenant_id, pin_id),
                )
            if cursor.rowcount != 1:
                raise ValueError("Publication claim is no longer active")
            if outcome.status in RESERVATION_RELEASING_STATES:
                self._release_reservation(connection, tenant_id, pin_id)

    # Scheduler support ------------------------------------------------------------------

    def expire_lapsed_approvals(self, tenant_id: str, now: datetime) -> list[str]:
        expired = []
        with closing(self._connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            for row in connection.execute(
                "SELECT pin_id,approval_json FROM pin_publications "
                "WHERE tenant_id=? AND state IN ('approved','rate_limited')",
                (tenant_id,),
            ).fetchall():
                approval = PinPublicationApproval.model_validate_json(row["approval_json"])
                if now >= approval.expires_at:
                    self._mark_expired(connection, tenant_id, row["pin_id"])
                    expired.append(row["pin_id"])
        return expired

    def list_due_pin_ids(self, tenant_id: str, now: datetime, limit: int) -> list[str]:
        due = []
        with closing(self._connect()) as connection:
            rows = connection.execute(
                "SELECT pin_id,state,approval_json,next_attempt_at FROM pin_publications "
                "WHERE tenant_id=? AND state IN ('approved','rate_limited') ORDER BY rowid",
                (tenant_id,),
            ).fetchall()
        for row in rows:
            approval = PinPublicationApproval.model_validate_json(row["approval_json"])
            if not approval.scheduled_at <= now < approval.expires_at:
                continue
            if row["next_attempt_at"] and now < datetime.fromisoformat(row["next_attempt_at"]):
                continue
            due.append((approval.scheduled_at, row["pin_id"]))
        return [pin_id for _, pin_id in sorted(due)[:limit]]

    def count_publications_by_state(self, tenant_id: str) -> dict[str, int]:
        with closing(self._connect()) as connection:
            return {
                row["state"]: row["total"]
                for row in connection.execute(
                    "SELECT state,COUNT(*) AS total FROM pin_publications "
                    "WHERE tenant_id=? GROUP BY state",
                    (tenant_id,),
                )
            }

    # Product events ---------------------------------------------------------------------

    def list_pin_records_for_products(self, tenant_id: str, product_ids: set[str]) -> list[dict]:
        records = []
        with closing(self._connect()) as connection:
            for row in connection.execute(
                "SELECT pin_id,state,draft_json,outcome_json FROM pin_publications "
                "WHERE tenant_id=?",
                (tenant_id,),
            ):
                draft = PinDraft.model_validate_json(row["draft_json"])
                if draft.product_id in product_ids:
                    outcome = json.loads(row["outcome_json"]) if row["outcome_json"] else {}
                    records.append(
                        {
                            "pin_id": row["pin_id"],
                            "state": row["state"],
                            "draft": draft,
                            "provider_pin_id": outcome.get("provider_pin_id"),
                        }
                    )
        return records

    def mark_pin_stale(self, tenant_id: str, pin_id: str, reason: str) -> bool:
        outcome = PublicationOutcome(status="stale", message=reason[:300])
        with closing(self._connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            cursor = connection.execute(
                "UPDATE pin_publications SET state='stale',outcome_json=?,next_attempt_at=NULL "
                f"WHERE tenant_id=? AND pin_id=? AND state IN {STALEABLE_STATES}",
                (outcome.model_dump_json(), tenant_id, pin_id),
            )
            if cursor.rowcount == 1:
                self._release_reservation(connection, tenant_id, pin_id)
                return True
        return False

    def list_published_pins(self, tenant_id: str) -> list[dict]:
        published = []
        with closing(self._connect()) as connection:
            for row in connection.execute(
                "SELECT pin_id,draft_json,outcome_json FROM pin_publications "
                "WHERE tenant_id=? AND state='published'",
                (tenant_id,),
            ):
                outcome = json.loads(row["outcome_json"] or "{}")
                if str(outcome.get("provider_pin_id") or "").isdigit():
                    published.append(
                        {
                            "pin_id": row["pin_id"],
                            "provider_pin_id": outcome["provider_pin_id"],
                            "product_id": PinDraft.model_validate_json(
                                row["draft_json"]
                            ).product_id,
                        }
                    )
        return published

    # Live Pin follow-up actions (update/withdraw) ----------------------------------------

    def queue_live_pin_action(
        self,
        tenant_id: str,
        pin_id: str,
        provider_pin_id: str,
        action: str,
        reason: str,
        payload: dict,
        now: datetime,
    ) -> str:
        encoded = json.dumps(payload, sort_keys=True)
        action_id = hashlib.sha256(
            json.dumps([tenant_id, pin_id, action, encoded]).encode()
        ).hexdigest()[:24]
        with closing(self._connect()) as connection, connection:
            connection.execute(
                "INSERT OR IGNORE INTO live_pin_actions "
                "(tenant_id,action_id,pin_id,provider_pin_id,action,reason,payload_json,created_at)"
                " VALUES (?,?,?,?,?,?,?,?)",
                (
                    tenant_id,
                    action_id,
                    pin_id,
                    provider_pin_id,
                    action,
                    reason[:300],
                    encoded,
                    now.isoformat(),
                ),
            )
        return action_id

    def list_live_pin_actions(self, tenant_id: str, states=("pending",)) -> list[dict]:
        placeholders = ",".join("?" for _ in states)
        with closing(self._connect()) as connection:
            return [
                {
                    **dict(row),
                    "payload": json.loads(row["payload_json"]),
                    "outcome": json.loads(row["outcome_json"]) if row["outcome_json"] else None,
                }
                for row in connection.execute(
                    "SELECT action_id,pin_id,provider_pin_id,action,reason,payload_json,state,"
                    "created_at,applied_at,outcome_json FROM live_pin_actions "
                    f"WHERE tenant_id=? AND state IN ({placeholders}) "
                    "ORDER BY created_at LIMIT 200",
                    (tenant_id, *states),
                )
            ]

    def claim_live_pin_action(self, tenant_id: str, action_id: str, now: datetime) -> dict:
        with closing(self._connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                "SELECT * FROM live_pin_actions WHERE tenant_id=? AND action_id=?",
                (tenant_id, action_id),
            ).fetchone()
            if not row:
                raise ValueError("Unknown live Pin action in this tenant")
            if row["state"] not in ("pending", "rate_limited"):
                raise ValueError(f"Live Pin action cannot run from state: {row['state']}")
            connection.execute(
                "UPDATE live_pin_actions SET state='running',applied_at=? "
                "WHERE tenant_id=? AND action_id=?",
                (now.isoformat(), tenant_id, action_id),
            )
            return {**dict(row), "payload": json.loads(row["payload_json"])}

    def record_live_pin_action_outcome(self, tenant_id, action_id, outcome) -> None:
        state = {"applied": "applied", "dry_run": "dry_run", "rate_limited": "rate_limited"}.get(
            outcome.status, outcome.status
        )
        with closing(self._connect()) as connection, connection:
            connection.execute(
                "UPDATE live_pin_actions SET state=?,outcome_json=? "
                "WHERE tenant_id=? AND action_id=? AND state='running'",
                (state, outcome.model_dump_json(), tenant_id, action_id),
            )
            if outcome.status in ("applied", "dry_run"):
                action = connection.execute(
                    "SELECT pin_id,action FROM live_pin_actions WHERE tenant_id=? AND action_id=?",
                    (tenant_id, action_id),
                ).fetchone()
                if action and action["action"] == "withdraw":
                    connection.execute(
                        "UPDATE pin_publications SET state='stale',outcome_json=? "
                        "WHERE tenant_id=? AND pin_id=? AND state IN ('published','dry_run')",
                        (
                            json.dumps(
                                {
                                    "status": "stale",
                                    "message": "Live Pin withdrawn after product change.",
                                }
                            ),
                            tenant_id,
                            action["pin_id"],
                        ),
                    )
                    self._release_reservation(connection, tenant_id, action["pin_id"])

    # Status -----------------------------------------------------------------------------

    def read_publication_status(self, tenant_id: str, pin_id: str) -> dict:
        with closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT state,approval_json,outcome_json,attempt_count,next_attempt_at "
                "FROM pin_publications WHERE tenant_id=? AND pin_id=?",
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
        with closing(self._connect()) as connection, connection:
            cursor = connection.execute(
                "UPDATE pin_publications SET state='published',outcome_json=? "
                "WHERE tenant_id=? AND pin_id=? AND state='uncertain'",
                (outcome.model_dump_json(), tenant_id, pin_id),
            )
            if cursor.rowcount != 1:
                raise ValueError("Only an uncertain publication can be reconciled")

    def check_writable(self) -> None:
        with closing(self._connect()) as connection:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                "CREATE TABLE IF NOT EXISTS health_probe (id INTEGER PRIMARY KEY, at TEXT)"
            )
            connection.rollback()
