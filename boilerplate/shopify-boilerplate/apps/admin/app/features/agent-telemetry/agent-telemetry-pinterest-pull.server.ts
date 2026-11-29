/** Scheduled Pinterest telemetry pull for one shop (connection from the setup wizard, else env mapping). */
import {
  PinterestAgentApiClient,
  PinterestConnectionFactory,
} from "../pinterest-engine/pinterest-agent-connection-and-api-client.server";
import { pinterestProfileForClient } from "../pinterest-engine/pinterest-client-profile";
import { pullPinterestAgentEvents } from "./agent-telemetry-instrumentation.server";

export async function pullPinterestAgentEventsForShop(shop: string) {
  // Premium clients pull from the premium agent; template and one-time clients from the launch agent.
  const connection = await new PinterestConnectionFactory().resolveForShop(shop, pinterestProfileForClient());
  if (!connection) return { pulled: 0, recorded: 0, cursor: 0, configured: false };
  const api = new PinterestAgentApiClient(connection);
  return { ...(await pullPinterestAgentEvents(shop, api)), configured: true };
}
