/** Add premium lifecycle work after native authentication and privacy decisions. */
import { PremiumApplicationFactory } from "./premium-application-factory.server";
import { PremiumConnectionResolver } from "./premium-connection-and-api-client.server";
import { PremiumInteractionCapture } from "./premium-snapshot-feed.server";
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import { PremiumWorkspaceRepository } from "./premium-workspace-repository.server";
export async function capturePremiumVerifiedAutomationEvent(
  shop: string,
  event: any,
) {
  // The caller has already verified the source signature, customer GID and timestamp.
  // Premium failure must not make native transactional/event handling unavailable.
  try {
    if (!new PremiumConnectionResolver().resolve(shop)) return;
    const app = new PremiumApplicationFactory().create(shop);
    if ((await app.workspace.settings()).enabled)
      await new PremiumInteractionCapture(
        app.store,
      ).recordVerifiedAutomationEvent(event);
  } catch {
    await new MarketingHistoryRecordRepository(shop)
      .saveRecord("premium:capture-health", "premium-status", "", {
        status: "source_capture_failed",
        at: Date.now(),
      })
      .catch(() => {});
  }
}
export async function queuePremiumCustomerErasure(
  shop: string,
  customerId: string,
) {
  const resolver = new PremiumConnectionResolver();
  if (!resolver.resolve(shop)) return;
  await new PremiumWorkspaceRepository(
    new MarketingHistoryRecordRepository(shop),
  ).queuePrivacy(customerId);
}
export async function disablePremiumOnUninstall(shop: string) {
  if (!new PremiumConnectionResolver().resolve(shop)) return;
  await new PremiumWorkspaceRepository(
    new MarketingHistoryRecordRepository(shop),
  ).queueLifecycle("pause");
}
export async function queuePremiumShopErasure(shop: string) {
  if (!new PremiumConnectionResolver().resolve(shop)) return;
  await new PremiumWorkspaceRepository(
    new MarketingHistoryRecordRepository(shop),
  ).queueLifecycle("erase-tenant");
}
