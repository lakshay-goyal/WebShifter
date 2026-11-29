/** Shared infra (setup wizard, telemetry pull, agents overview) follows the client's plugin tier. */
import { expect, test } from "bun:test";
import {
  pinterestProfileForClient,
  pinterestWorkspaceHref,
} from "../../apps/admin/app/features/pinterest-engine/pinterest-client-profile";
import { clientPluginTier } from "../../apps/admin/app/features/plugin-dashboard/plugin-tier";
import { PinterestConnectionFactory } from "../../apps/admin/app/features/pinterest-engine/pinterest-agent-connection-and-api-client.server";

test("premium clients use the premium profile and workspace; others keep launch", () => {
  expect(pinterestProfileForClient("premium")).toBe("premium");
  expect(pinterestProfileForClient("one-time")).toBe("launch");
  expect(pinterestProfileForClient("all")).toBe("launch");
  expect(pinterestProfileForClient()).toBe(pinterestProfileForClient(clientPluginTier)); // defaults to this client's tier
  expect(pinterestWorkspaceHref(pinterestProfileForClient("premium"))).toBe("/app/pinterest-agent-premium");
  expect(pinterestWorkspaceHref(pinterestProfileForClient("one-time"))).toBe("/app/pinterest-agent");
});

test("the setup-wizard connection only applies to the client's own profile", async () => {
  // No env mapping: only a stored setup connection could resolve, and it is never read for the other profile.
  const premiumClient = new PinterestConnectionFactory({ PINTEREST_AGENT_CONNECTIONS_JSON: "{}" }, "premium");
  expect(premiumClient.resolve("one.myshopify.com", "launch")).toBeNull();
  await expect(premiumClient.resolveForShop("one.myshopify.com", "launch")).resolves.toBeNull();
});
