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
                "CREATE TABLE IF NOT EXISTS settings (id TEXT PRIMARY KEY,value TEXT NOT NULL)"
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
