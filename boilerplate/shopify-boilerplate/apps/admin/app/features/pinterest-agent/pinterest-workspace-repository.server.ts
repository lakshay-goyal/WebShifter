/** Merchant-editable evidence, opt-in settings and offline-readable handoff stay shop-scoped. */
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import type { PinterestProfile } from "./pinterest-plugin-contracts";
export class PinterestWorkspaceRepository {
  readonly records: MarketingHistoryRecordRepository;
  constructor(shop: string) {
    this.records = new MarketingHistoryRecordRepository(shop);
  }
  async settings(profile: PinterestProfile) {
    return (
      (await this.records.findRecordById<{
        enabled: boolean;
        automaticReviews: boolean;
      }>(`pinterest:${profile}:settings`)) || {
        enabled: false,
        automaticReviews: false,
      }
    );
  }
  saveSettings(
    profile: PinterestProfile,
    value: { enabled: boolean; automaticReviews: boolean },
  ) {
    return this.records.saveRecord(
      `pinterest:${profile}:settings`,
      "pinterest-settings",
      "",
      value,
    );
  }
  async evidence() {
    return (
      (await this.records.findRecordById<Record<string, any>>(
        "pinterest:evidence",
      )) || {}
    );
  }
  saveEvidence(value: Record<string, unknown>) {
    return this.records.saveRecord(
      "pinterest:evidence",
      "pinterest-evidence",
      "",
      value,
    );
  }
  cache(profile: PinterestProfile, value: unknown) {
    return this.records.saveRecord(
      `pinterest:${profile}:dashboard`,
      "pinterest-dashboard",
      "",
      { savedAt: new Date().toISOString(), value },
    );
  }
  cached(profile: PinterestProfile) {
    return this.records.findRecordById<{ savedAt: string; value: any }>(
      `pinterest:${profile}:dashboard`,
    );
  }
}
