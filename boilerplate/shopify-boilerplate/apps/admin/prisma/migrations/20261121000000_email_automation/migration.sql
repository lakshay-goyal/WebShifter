CREATE TABLE "EmailAutomationPackage" ("shop" TEXT NOT NULL PRIMARY KEY, "payload" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT false, "updatedAt" DATETIME NOT NULL);
CREATE TABLE "EmailAutomationJob" ("id" TEXT NOT NULL PRIMARY KEY, "shop" TEXT NOT NULL, "workflowId" TEXT NOT NULL, "customerId" TEXT NOT NULL, "subject" TEXT NOT NULL, "stepId" TEXT NOT NULL, "dueAt" DATETIME NOT NULL, "status" TEXT NOT NULL DEFAULT 'pending', "attempts" INTEGER NOT NULL DEFAULT 0, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL);
CREATE INDEX "EmailAutomationJob_status_dueAt_idx" ON "EmailAutomationJob"("status", "dueAt");
CREATE INDEX "EmailAutomationJob_shop_customerId_idx" ON "EmailAutomationJob"("shop", "customerId");
