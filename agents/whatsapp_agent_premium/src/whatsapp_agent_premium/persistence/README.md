# Persistence

Read and write tenant-scoped records through interchangeable SQL backends.

[Project walkthrough](../../../START_HERE.md) · [Complete code map](../../../docs/CODE_MAP.md)

## Files

- [sqlite_tenant_repository.py](sqlite_tenant_repository.py): `SqliteTenantRecordRepository`.
- [supabase_postgres_repository.py](supabase_postgres_repository.py): `SupabasePostgresTenantRecordRepository`.
- [tenant_repository_contract.py](tenant_repository_contract.py): `TenantRecordRepository`.
- [transactional_sql_repository.py](transactional_sql_repository.py): `TransactionalSqlTenantRepository`.

Keep new files and classes specific to this responsibility. See the project naming guide.
