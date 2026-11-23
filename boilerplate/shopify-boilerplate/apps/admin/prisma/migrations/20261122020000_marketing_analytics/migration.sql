CREATE TABLE "MarketingRecord" (
 "shop" TEXT NOT NULL, "id" TEXT NOT NULL, "kind" TEXT NOT NULL, "parent" TEXT NOT NULL DEFAULT '',
 "payload" TEXT NOT NULL, "createdAt" BIGINT NOT NULL, "updatedAt" BIGINT NOT NULL,
 PRIMARY KEY ("shop", "id")
);
CREATE INDEX "MarketingRecord_shop_kind_parent_createdAt_idx" ON "MarketingRecord"("shop", "kind", "parent", "createdAt");
CREATE INDEX "MarketingRecord_shop_kind_createdAt_idx" ON "MarketingRecord"("shop", "kind", "createdAt");
