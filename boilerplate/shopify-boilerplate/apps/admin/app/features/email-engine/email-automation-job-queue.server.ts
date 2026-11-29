/** Tier-neutral store actions on the email job table (the agents dashboard offers them in every tier). */
import db from "../../db.server";

/** Client action: return expired (or held) jobs to the queue now. Returns the number re-queued. */
export async function requeueEmailAutomationJobs(
  shop: string,
  ids: string[],
  database: typeof db = db,
  now = Date.now(),
): Promise<number> {
  const result = await database.emailAutomationJob.updateMany({
    where: { shop, id: { in: ids.slice(0, 200) }, status: { in: ["expired", "held"] } },
    data: { status: "pending", dueAt: new Date(now), claimedAt: null, error: "Re-queued by the store" },
  });
  return result.count;
}
