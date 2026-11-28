"""Durable command identities prevent an HTTP retry from repeating an uncertain operation."""

import hashlib
import json
import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path


class PinterestHttpOperationRepository:
    def __init__(self, directory: Path):
        directory.mkdir(parents=True, exist_ok=True)
        self.path = directory / "http-operations.sqlite3"
        self.mutation_lock = threading.Lock()
        with self.connect() as db:
            db.executescript(
                "CREATE TABLE IF NOT EXISTS commands (id TEXT PRIMARY KEY, "
                "digest TEXT NOT NULL, state TEXT NOT NULL, result TEXT); "
                "CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY,value TEXT NOT NULL); "
                "CREATE TABLE IF NOT EXISTS product_events (event_id TEXT PRIMARY KEY, "
                "digest TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL, "
                "received_at TEXT NOT NULL, processed_at TEXT, result TEXT)"
            )

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=15)
        db.row_factory = sqlite3.Row
        try:
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    def claim_command(self, key: str, command: str, payload: dict):
        digest = hashlib.sha256(json.dumps([command, payload], sort_keys=True).encode()).hexdigest()
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT * FROM commands WHERE id=?", (key,)).fetchone()
            if row:
                if row["digest"] != digest:
                    raise ValueError("Idempotency key belongs to different content")
                if row["state"] != "complete":
                    raise ValueError(
                        "Command is running or uncertain; inspect state before another action"
                    )
                return json.loads(row["result"])
            db.execute("INSERT INTO commands VALUES (?,?,?,NULL)", (key, digest, "running"))
        return None

    def finish_command(self, key: str, result: dict):
        value = json.dumps(result)
        if len(value.encode()) > 5000000:
            raise ValueError("Service result exceeds response limit")
        with self.connect() as db:
            db.execute(
                "UPDATE commands SET state='complete',result=? WHERE id=? AND state='running'",
                (value, key),
            )

    def set_value(self, name: str, value):
        with self.connect() as db:
            db.execute(
                "INSERT INTO settings VALUES (?,?) "
                "ON CONFLICT(id) DO UPDATE SET value=excluded.value",
                (name, json.dumps(value)),
            )

    def get_value(self, name: str, default=None):
        with self.connect() as db:
            row = db.execute("SELECT value FROM settings WHERE id=?", (name,)).fetchone()
        return json.loads(row[0]) if row else default

    def command_status(self):
        with self.connect() as db:
            return [
                dict(row)
                for row in db.execute("SELECT id,state FROM commands ORDER BY rowid DESC LIMIT 50")
            ]

    # Product/stock event inbox: one row per platform event id, processed at most once.

    def enqueue_product_event(self, event_id: str, payload: dict, received_at: str) -> bool:
        digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
        with self.connect() as db:
            row = db.execute(
                "SELECT digest FROM product_events WHERE event_id=?", (event_id,)
            ).fetchone()
            if row:
                if row["digest"] != digest:
                    raise ValueError("Event identity belongs to different content")
                return False
            db.execute(
                "INSERT INTO product_events (event_id,digest,payload,state,received_at) "
                "VALUES (?,?,?,'pending',?)",
                (event_id, digest, json.dumps(payload), received_at),
            )
        return True

    def claim_pending_product_events(self, limit: int = 50) -> list[dict]:
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            rows = db.execute(
                "SELECT event_id,payload FROM product_events WHERE state='pending' "
                "ORDER BY received_at LIMIT ?",
                (limit,),
            ).fetchall()
            for row in rows:
                db.execute(
                    "UPDATE product_events SET state='processing' WHERE event_id=?",
                    (row["event_id"],),
                )
        return [{"event_id": row["event_id"], **json.loads(row["payload"])} for row in rows]

    def finish_product_event(self, event_id: str, state: str, result: dict, processed_at: str):
        with self.connect() as db:
            db.execute(
                "UPDATE product_events SET state=?,result=?,processed_at=? WHERE event_id=?",
                (state, json.dumps(result)[:20000], processed_at, event_id),
            )

    def release_stuck_product_events(self, older_than: str) -> None:
        with self.connect() as db:
            db.execute(
                "UPDATE product_events SET state='pending' WHERE state='processing' "
                "AND received_at<?",
                (older_than,),
            )

    def product_event_status(self, limit: int = 20) -> list[dict]:
        with self.connect() as db:
            return [
                {**dict(row), "result": json.loads(row["result"]) if row["result"] else None}
                for row in db.execute(
                    "SELECT event_id,state,received_at,processed_at,result FROM product_events "
                    "ORDER BY received_at DESC LIMIT ?",
                    (limit,),
                )
            ]

    def check_writable(self) -> None:
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("SELECT 1 FROM settings LIMIT 1")
