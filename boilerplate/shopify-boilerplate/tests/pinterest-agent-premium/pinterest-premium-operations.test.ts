/** Premium plugin: its own operation catalog, independent of the one-time launch plugin. */
import { expect, test } from "bun:test";
import premiumOperations from "../../apps/admin/app/features/pinterest-agent-premium/pinterest-premium-operations.json";
import { buildPinterestCommand } from "../../apps/admin/app/features/pinterest-engine/pinterest-plugin-contracts";

test("premium operations offer reviews, worker and experiments but no launch-only commands", () => {
  const ids = premiumOperations.map((item: any) => item.id);
  expect(ids).toEqual(expect.arrayContaining(["review", "worker", "evaluate-experiment", "approve-pin"]));
  for (const launchOnly of ["enable-scheduler", "prepare", "publish-pin", "apply-live-action"])
    expect(ids).not.toContain(launchOnly);
});

test("premium review requires a known cadence", () => {
  expect(() => buildPinterestCommand(premiumOperations, "review", { cadence: "hourly" }, "owner")).toThrow();
  expect(buildPinterestCommand(premiumOperations, "review", { cadence: "weekly" }, "owner")).toEqual({
    actor: "owner",
    cadence: "weekly",
  });
  expect(() => buildPinterestCommand(premiumOperations, "publish-pin", { identifier: "abc", confirm: "yes" }, "owner")).toThrow();
});
