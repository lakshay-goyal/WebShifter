"""Sqlite tenant repository."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from whatsapp_agent_premium.persistence.transactional_sql_repository import (
    TransactionalSqlTenantRepository,
)


class SqliteTenantRecordRepository(TransactionalSqlTenantRepository):
    """Persist tenant records in a local SQLite database with transactional write locks."""

    def __init__(self, path: str | Path):
        super().__init__()
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._open_database_connection() as connection:
            connection.execute("PRAGMA journal_mode=WAL")
            connection.execute(
                "CREATE TABLE IF NOT EXISTS records ("
                "tenant_id TEXT NOT NULL,kind TEXT NOT NULL,id TEXT NOT NULL,"
                "payload TEXT NOT NULL,updated_at TEXT NOT NULL,"
                "PRIMARY KEY(tenant_id,kind,id))"
            )

    def _open_database_connection(self):
        return sqlite3.connect(str(self.path), timeout=30)

    def _begin_tenant_transaction(self, connection, tenant_id):
        connection.execute("BEGIN IMMEDIATE")

    def _convert_sql_placeholders(self, statement):
        return statement
