/** Compose the server-only premium bridge from narrow class contracts. */
import db from "../../db.server";
import { MarketingHistoryRecordRepository } from "../marketing-history/marketing-history-record-repository.server";
import {
  PremiumApiClient,
  PremiumConnectionResolver,
} from "./premium-connection-and-api-client.server";
import { PremiumWorkspaceRepository } from "./premium-workspace-repository.server";
import { PremiumSnapshotFeed } from "./premium-snapshot-feed.server";
import {
  PremiumBackgroundJobs,
  PremiumFeedbackSynchronizer,
} from "./premium-feedback-and-jobs.server";
export class PremiumApplicationFactory {
  constructor(readonly resolver = new PremiumConnectionResolver()) {}
  create(shop: string) {
    const connection = this.resolver.require(shop),
      store = new MarketingHistoryRecordRepository(shop),
      workspace = new PremiumWorkspaceRepository(store),
      api = new PremiumApiClient(connection);
    const native = {
      suppress: async (customerId: string, reason: string) => {
        await db.emailAutomationSuppression.upsert({
          where: { shop_customerId: { shop, customerId } },
          create: { shop, customerId, reason },
          update: { reason },
        });
      },
      suppressions: async () => {
        const rows = await db.emailAutomationSuppression.findMany({
          where: { shop },
          take: 10001,
        });
        if (rows.length > 10000)
          throw Error("Too many suppressions for premium feed");
        return rows;
      },
      workflows: async () => {
        const groups = await db.emailAutomationJob.groupBy({
          by: ["workflowId", "status"],
          where: { shop },
          _count: true,
          _min: { dueAt: true },
        });
        const workflows = new Map<
          string,
          {
            workflow_id: string;
            queued: number;
            failed: number;
            completed: number;
            oldest_due_at: string | null;
          }
        >();
        for (const row of groups) {
          const value = workflows.get(row.workflowId) || {
            workflow_id: row.workflowId,
            queued: 0,
            failed: 0,
            completed: 0,
            oldest_due_at: null,
          };
          if (["pending", "processing"].includes(row.status)) {
            value.queued += row._count;
            if (
              row._min.dueAt &&
              (!value.oldest_due_at ||
                row._min.dueAt.toISOString() < value.oldest_due_at)
            )
              value.oldest_due_at = row._min.dueAt.toISOString();
          } else if (["failed", "held"].includes(row.status))
            value.failed += row._count;
          else if (row.status === "done") value.completed += row._count;
          workflows.set(row.workflowId, value);
        }
        return [...workflows.values()];
      },
    };
    const feedback = new PremiumFeedbackSynchronizer(store, api, native);
    return {
      connection,
      store,
      workspace,
      api,
      feedback,
      feed: new PremiumSnapshotFeed(
        store,
        native,
        connection,
        Date.now,
        10000,
        connection.trackingState,
      ),
      jobs: new PremiumBackgroundJobs(workspace, api, feedback),
    };
  }
}
