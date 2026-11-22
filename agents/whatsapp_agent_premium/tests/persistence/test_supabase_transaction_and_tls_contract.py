from unittest.mock import Mock, patch

import pytest

from whatsapp_agent_premium.data_models.application_exceptions import ConfigurationError
from whatsapp_agent_premium.persistence.supabase_postgres_repository import (
    SupabasePostgresTenantRecordRepository,
)


def test_supabase_uses_transaction_local_tenant_and_advisory_lock():
    repository = SupabasePostgresTenantRecordRepository(
        "postgresql://user:password@example.com/database"
    )
    connection = Mock()
    repository._begin_tenant_transaction(connection, "tenant-a")
    queries = connection.execute.call_args_list
    assert "SET LOCAL search_path" in queries[0].args[0]
    assert "pg_advisory_xact_lock" in queries[1].args[0]
    assert queries[2].args == ("SELECT set_config('app.tenant_id',%s,true)", ("tenant-a",))
    assert repository._convert_sql_placeholders(
        "SELECT payload FROM records WHERE tenant_id=?"
    ).endswith("tenant_id=%s")


def test_supabase_requires_tls_and_does_not_downgrade_verification():
    with patch("psycopg.connect") as connect:
        SupabasePostgresTenantRecordRepository(
            "postgresql://user:password@example.com/database?sslmode=verify-full"
        )._open_database_connection()
        assert connect.call_args.kwargs["sslmode"] == "verify-full"
        assert connect.call_args.kwargs["prepare_threshold"] is None
    with pytest.raises(ConfigurationError):
        SupabasePostgresTenantRecordRepository(
            "postgresql://user:password@example.com/database?sslmode=disable"
        )._open_database_connection()
