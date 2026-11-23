-- Preserve the original migration for installations that may have applied it.
-- Existing packages require review/reactivation after this runtime upgrade.
ALTER TABLE "EmailAutomationPackage" ADD COLUMN "revision" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "EmailAutomationJob" ADD COLUMN "runId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EmailAutomationJob" ADD COLUMN "packageRevision" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "EmailAutomationJob" ADD COLUMN "eventData" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "EmailAutomationJob" ADD COLUMN "triggeredAt" DATETIME NOT NULL DEFAULT '1970-01-01T00:00:00.000Z';
ALTER TABLE "EmailAutomationJob" ADD COLUMN "recovery" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "EmailAutomationJob" ADD COLUMN "providerId" TEXT;
ALTER TABLE "EmailAutomationJob" ADD COLUMN "sendStartedAt" DATETIME;
ALTER TABLE "EmailAutomationJob" ADD COLUMN "error" TEXT;
UPDATE "EmailAutomationPackage" SET "active" = false;
UPDATE "EmailAutomationJob" SET "status" = 'cancelled' WHERE "status" IN ('pending', 'processing');
CREATE TABLE "EmailAutomationSuppression" ("shop" TEXT NOT NULL, "customerId" TEXT NOT NULL, "reason" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("shop", "customerId"));
CREATE TABLE "EmailAutomationActivity" ("shop" TEXT NOT NULL, "customerId" TEXT NOT NULL, "occurredAt" DATETIME NOT NULL, PRIMARY KEY ("shop", "customerId"));
