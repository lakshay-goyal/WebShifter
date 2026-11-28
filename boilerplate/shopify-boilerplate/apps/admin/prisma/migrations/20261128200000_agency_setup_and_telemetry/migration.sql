-- Wave B: client-entered per-shop settings (encrypted secrets), agent telemetry events and daily rollups.
CREATE TABLE "AgencyChannelSettings" ("shop" TEXT NOT NULL, "channel" TEXT NOT NULL, "settings" TEXT NOT NULL DEFAULT '{}', "secrets" TEXT NOT NULL DEFAULT '{}', "updatedAt" DATETIME NOT NULL, PRIMARY KEY ("shop", "channel"));
CREATE TABLE "AgentEvent" ("tenant" TEXT NOT NULL, "id" TEXT NOT NULL, "agent" TEXT NOT NULL, "type" TEXT NOT NULL, "package_rev" TEXT, "workflow_id" TEXT, "step_id" TEXT, "customer_ref" TEXT, "order_id" TEXT, "revenue" REAL, "currency" TEXT, "attrs" TEXT NOT NULL DEFAULT '{}', "occurred_at" DATETIME NOT NULL, PRIMARY KEY ("tenant", "id"));
CREATE INDEX "AgentEvent_tenant_agent_type_occurred_at_idx" ON "AgentEvent"("tenant", "agent", "type", "occurred_at");
CREATE INDEX "AgentEvent_tenant_customer_ref_idx" ON "AgentEvent"("tenant", "customer_ref");
CREATE TABLE "AgentMetricDaily" ("tenant" TEXT NOT NULL, "agent" TEXT NOT NULL, "metric" TEXT NOT NULL, "day" TEXT NOT NULL, "value" REAL NOT NULL, PRIMARY KEY ("tenant", "agent", "metric", "day"));
CREATE INDEX "AgentMetricDaily_tenant_day_idx" ON "AgentMetricDaily"("tenant", "day");
