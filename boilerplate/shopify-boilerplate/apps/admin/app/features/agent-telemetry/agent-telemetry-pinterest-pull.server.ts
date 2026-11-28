/** Scheduled Pinterest telemetry pull for one shop (connection from the setup wizard, else env mapping). */
import {
  PinterestAgentApiClient,
  PinterestConnectionFactory,
} from "../pinterest-agent/pinterest-agent-connection-and-api-client.server";
import { pullPinterestAgentEvents } from "./agent-telemetry-instrumentation.server";

export async function pullPinterestAgentEventsForShop(shop: string) {
  const connection = await new PinterestConnectionFactory().resolveForShop(shop, "launch");
  if (!connection) return { pulled: 0, recorded: 0, cursor: 0, configured: false };
  const api = new PinterestAgentApiClient(connection);
  return { ...(await pullPinterestAgentEvents(shop, api)), configured: true };
}
