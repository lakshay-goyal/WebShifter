/**
 * Which Pinterest profile this client's shared infrastructure (setup wizard, telemetry pull, agents overview)
 * configures and reads. A premium client ships only the premium plugin, so it must never fall back to the
 * launch profile; the template ("all") and one-time clients keep the launch profile.
 */
import { clientPluginTier } from "../plugin-dashboard/plugin-tier";
import type { PinterestProfile } from "./pinterest-plugin-contracts";

type ClientPluginTier = typeof clientPluginTier;

export function pinterestProfileForClient(tier: ClientPluginTier = clientPluginTier): PinterestProfile {
  return tier === "premium" ? "premium" : "launch";
}

/** Admin workspace route for a Pinterest profile. */
export function pinterestWorkspaceHref(profile: PinterestProfile = pinterestProfileForClient()) {
  return profile === "premium" ? "/app/pinterest-agent-premium" : "/app/pinterest-agent";
}
