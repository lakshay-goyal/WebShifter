import { expect, test } from "bun:test";
import { createRequire } from "node:module";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withSettingsWriteLock } from "../../apps/admin/app/lib/settings-lock.server";
const require = createRequire(
  new URL("../../apps/admin/package.json", import.meta.url),
);
const { PrismaClient } = require("@prisma/client");
test("durable SQLite lock rejects overlapping publication and recovers clean completion/failure", async () => {
  const dir = await mkdtemp(join(tmpdir(), "settings-lock-"));
  const db = new PrismaClient({
    datasourceUrl: `file:${join(dir, "test.sqlite")}`,
  });
  try {
    await db.$executeRawUnsafe(
      'CREATE TABLE "SettingsWriteLock" ("shop" TEXT NOT NULL PRIMARY KEY, "acquiredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)',
    );
    let release!: () => void;
    let entered!: () => void;
    const inside = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = withSettingsWriteLock(
      db,
      "example.myshopify.com",
      async () => {
        entered();
        await hold;
        return "first";
      },
    );
    await inside;
    try {
      await withSettingsWriteLock(
        db,
        "example.myshopify.com",
        async () => "wrong",
      );
      throw new Error("Lock did not reject");
    } catch (error) {
      expect(error instanceof Response && error.status).toBe(409);
    }
    release();
    expect(await first).toBe("first");
    await expect(
      withSettingsWriteLock(db, "example.myshopify.com", async () => {
        throw new Error("provider failed");
      }),
    ).rejects.toThrow("provider failed");
    expect(
      await withSettingsWriteLock(
        db,
        "example.myshopify.com",
        async () => "next",
      ),
    ).toBe("next");
    await db.settingsWriteLock.create({
      data: { shop: "crashed.myshopify.com" },
    });
    try {
      await withSettingsWriteLock(
        db,
        "crashed.myshopify.com",
        async () => "wrong",
      );
    } catch (error) {
      expect(error instanceof Response && error.status).toBe(409);
    }
  } finally {
    await db.$disconnect();
    await rm(dir, { recursive: true, force: true });
  }
});
