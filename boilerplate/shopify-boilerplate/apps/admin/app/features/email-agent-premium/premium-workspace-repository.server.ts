/** Persist installation activation, schedules, leases and privacy jobs without secrets. */
import { createHash } from "node:crypto";
import type { MarketingHistoryRecordStorage } from "../marketing-history/marketing-history-record-repository.server";
export interface PremiumWorkspaceSettings {
  enabled: boolean;
  scheduleOwner: "python" | "plugin";
  daily: boolean;
  weekly: boolean;
  monthly: boolean;
  worker: boolean;
  timezone: string;
}
export const DEFAULT_PREMIUM_SETTINGS: PremiumWorkspaceSettings = {
  enabled: false,
  scheduleOwner: "python",
  daily: true,
  weekly: true,
  monthly: false,
  worker: false,
  timezone: "UTC",
};
export class PremiumWorkspaceRepository {
  constructor(readonly store: MarketingHistoryRecordStorage) {}
  async settings() {
    return {
      ...DEFAULT_PREMIUM_SETTINGS,
      ...(await this.store.findRecordById<Partial<PremiumWorkspaceSettings>>(
        "premium:settings",
      )),
    };
  }
  async saveSettings(input: PremiumWorkspaceSettings) {
    if (
      typeof input.enabled !== "boolean" ||
      !["python", "plugin"].includes(input.scheduleOwner) ||
      [input.daily, input.weekly, input.monthly, input.worker].some(
        (value) => typeof value !== "boolean",
      )
    )
      throw Error("Invalid premium activation settings");
    try {
      new Intl.DateTimeFormat("en", { timeZone: input.timezone }).format();
    } catch {
      throw Error("Choose a valid timezone");
    }
    await this.store.saveRecord(
      "premium:settings",
      "premium-setting",
      "",
      input,
    );
  }
  async claimJob(key: string) {
    const id = "premium:job:" + createHash("sha256").update(key).digest("hex");
    const claimed = await this.store.runInDatabaseTransaction((tx) =>
      tx.insertRecordIfMissing(id, "premium-job", "", {
        key,
        status: "submitting",
        at: Date.now(),
      }),
    );
    return { id, claimed };
  }
  async finishJob(id: string, status: string) {
    await this.store.saveRecord(id, "premium-job", "", {
      status,
      at: Date.now(),
    });
  }
  async queuePrivacy(customerId: string) {
    if (!/^gid:\/\/shopify\/Customer\/\d+$/.test(customerId))
      throw Error("Invalid customer identity");
    const id =
      "premium:privacy:" +
      createHash("sha256").update(customerId).digest("hex");
    await this.store.insertRecordIfMissing(id, "premium-privacy", "", {
      customerId,
      status: "pending",
      at: Date.now(),
    });
  }
  async queueLifecycle(kind: "pause" | "erase-tenant") {
    await this.store.saveRecord(
      `premium:lifecycle:${kind}`,
      "premium-lifecycle",
      "",
      { kind, status: "pending", at: Date.now() },
    );
    await this.saveSettings({
      ...(await this.settings()),
      enabled: false,
      worker: false,
    });
  }
}
