-- Reviewed, explicit initialization for a dedicated Supabase Postgres backend.
-- Apply with a database administrator, then run the app as a non-owner role with
-- USAGE on this schema and SELECT/INSERT/UPDATE/DELETE on records only.
-- Keep whatsapp_premium OUT of Supabase exposed Data API schemas.
CREATE SCHEMA IF NOT EXISTS whatsapp_premium;
REVOKE ALL ON SCHEMA whatsapp_premium FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS whatsapp_premium.records (
  tenant_id text NOT NULL,
  kind text NOT NULL,
  id text NOT NULL,
  payload text NOT NULL,
  updated_at text NOT NULL,
  PRIMARY KEY (tenant_id, kind, id)
);
ALTER TABLE whatsapp_premium.records ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_premium.records FORCE ROW LEVEL SECURITY;
REVOKE ALL ON whatsapp_premium.records FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS tenant_scope ON whatsapp_premium.records;
CREATE POLICY tenant_scope ON whatsapp_premium.records
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
-- The application checks tenant scope before setting this server-side context.
-- Do not grant clients direct access to this internal backend role.
