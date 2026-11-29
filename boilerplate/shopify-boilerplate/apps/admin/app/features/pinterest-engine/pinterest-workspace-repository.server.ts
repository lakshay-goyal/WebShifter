/** Merchant-editable evidence, opt-in settings and offline-readable handoff stay shop-scoped. */
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import type { PinterestProfile } from "./pinterest-plugin-contracts";
/** Persisted per shop and profile; wave B's setup wizard can extend this record. */
export type PinterestWorkspaceSettings = {
  enabled: boolean;
  automaticReviews: boolean;
  /** Headless storefront origin for products without onlineStoreUrl (launch feed). */
  storefrontBaseUrl?: string;
};
export class PinterestWorkspaceRepository {
  readonly records: MarketingHistoryRecordRepository;
  constructor(shop: string) {
    this.records = new MarketingHistoryRecordRepository(shop);
  }
  async settings(profile: PinterestProfile): Promise<PinterestWorkspaceSettings> {
    return (
      (await this.records.findRecordById<PinterestWorkspaceSettings>(
        `pinterest:${profile}:settings`,
      )) || {
        enabled: false,
        automaticReviews: false,
      }
    );
  }
  saveSettings(profile: PinterestProfile, value: PinterestWorkspaceSettings) {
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
