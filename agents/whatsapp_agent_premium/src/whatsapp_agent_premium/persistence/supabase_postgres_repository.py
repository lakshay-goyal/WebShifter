"""Supabase postgres repository."""

from __future__ import annotations

import hashlib

from whatsapp_agent_premium.persistence.transactional_sql_repository import (
    TransactionalSqlTenantRepository,
)


class SupabasePostgresTenantRecordRepository(TransactionalSqlTenantRepository):
    """Direct Supabase Postgres connection; private schema outside the Data API.

    Apply deploy/schema.sql explicitly before using this adapter. No automatic
    migration or privileged account creation occurs on application startup.
    """

    def __init__(self, database_url: str):
        super().__init__()
        self._database_url = database_url

    def _open_database_connection(self):
        import psycopg
        from psycopg.conninfo import conninfo_to_dict

        options = conninfo_to_dict(self._database_url)
        if options.get("sslmode") in {"disable", "allow", "prefer"}:
            from whatsapp_agent_premium.data_models.application_exceptions import (
                ConfigurationError,
            )

            raise ConfigurationError("Supabase requires an encrypted database connection")
        options.setdefault("sslmode", "require")
        return psycopg.connect(**options, connect_timeout=10, prepare_threshold=None)

    def _begin_tenant_transaction(self, connection, tenant_id):
        connection.execute("SET LOCAL search_path TO whatsapp_premium, pg_catalog")
        key = int.from_bytes(hashlib.sha256(tenant_id.encode()).digest()[:8], "big", signed=True)
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (key,))
        connection.execute("SELECT set_config('app.tenant_id',%s,true)", (tenant_id,))

    def _convert_sql_placeholders(self, statement):
        return statement.replace("?", "%s")
