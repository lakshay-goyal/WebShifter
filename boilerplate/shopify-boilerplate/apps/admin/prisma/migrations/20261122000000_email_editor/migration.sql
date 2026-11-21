CREATE TABLE "EmailAutomationWorkspace" (
 "shop" TEXT NOT NULL PRIMARY KEY,
 "version" INTEGER NOT NULL DEFAULT 0,
 "draft" TEXT NOT NULL
);
CREATE TABLE "EmailAutomationRevision" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "shop" TEXT NOT NULL,
 "document" TEXT NOT NULL,
 "payload" TEXT NOT NULL,
 "createdAt" BIGINT NOT NULL
);
CREATE INDEX "EmailAutomationRevision_shop_createdAt_idx" ON "EmailAutomationRevision"("shop", "createdAt");
