-- Email runtime profile email/2: processing leases, cap accounting, revision pinning, webhook idempotency and product interest.
ALTER TABLE "EmailAutomationJob" ADD COLUMN "claimedAt" DATETIME;
ALTER TABLE "EmailAutomationJob" ADD COLUMN "commercial" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "EmailAutomationJob_shop_customerId_commercial_sendStartedAt_idx" ON "EmailAutomationJob"("shop", "customerId", "commercial", "sendStartedAt");
CREATE TABLE "EmailAutomationPackageRevision" ("shop" TEXT NOT NULL, "revision" TEXT NOT NULL, "payload" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("shop", "revision"));
CREATE TABLE "EmailAutomationWebhookReceipt" ("shop" TEXT NOT NULL, "webhookId" TEXT NOT NULL, "topic" TEXT NOT NULL, "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("shop", "webhookId"));
CREATE TABLE "EmailAutomationBackInStockSubscription" ("id" TEXT NOT NULL PRIMARY KEY, "shop" TEXT NOT NULL, "customerId" TEXT NOT NULL, "productId" TEXT NOT NULL, "variantId" TEXT NOT NULL, "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "notifiedAt" DATETIME);
CREATE UNIQUE INDEX "EmailAutomationBackInStockSubscription_shop_customerId_variantId_key" ON "EmailAutomationBackInStockSubscription"("shop", "customerId", "variantId");
CREATE INDEX "EmailAutomationBackInStockSubscription_shop_variantId_idx" ON "EmailAutomationBackInStockSubscription"("shop", "variantId");
CREATE TABLE "EmailAutomationInventoryLevel" ("shop" TEXT NOT NULL, "inventoryItemId" TEXT NOT NULL, "available" INTEGER NOT NULL, "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("shop", "inventoryItemId"));
