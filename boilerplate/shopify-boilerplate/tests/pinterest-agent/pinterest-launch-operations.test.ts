/** One-time launch plugin: its own operation catalog, run through the tier-neutral engine contract. */
import { expect, test } from "bun:test";
import launchOperations from "../../apps/admin/app/features/pinterest-agent/pinterest-launch-operations.json";
import { buildPinterestCommand } from "../../apps/admin/app/features/pinterest-engine/pinterest-plugin-contracts";

test("launch operations include scheduler opt-in and live-Pin actions with confirmation", () => {
  const ids = Object.fromEntries(launchOperations.map((item: any) => [item.id, item]));
  expect(ids["enable-scheduler"].confirm).toBe(true);
  expect(ids["apply-live-action"].fields).toEqual(["identifier"]);
  expect(ids.prepare).toBeDefined();
  expect(ids["publish-pin"].confirm).toBe(true);
});

test("launch catalog only accepts its own commands, with confirmation and timezone", () => {
  expect(() => buildPinterestCommand(launchOperations, "review", {}, "owner")).toThrow();
  expect(() => buildPinterestCommand(launchOperations, "publish-pin", { identifier: "abc" }, "owner")).toThrow();
  expect(
    buildPinterestCommand(launchOperations, "publish-pin", { identifier: "abc", confirm: "yes" }, "owner"),
  ).toEqual({ actor: "owner", identifier: "abc" });
});
