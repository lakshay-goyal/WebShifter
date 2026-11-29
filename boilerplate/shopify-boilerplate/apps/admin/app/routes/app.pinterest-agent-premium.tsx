/** Premium plugin route: the engine workspace driven by the premium operation catalog. */
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { createPinterestDashboardHandlers } from "../features/pinterest-engine/pinterest-dashboard-request-handlers.server";
import premiumOperations from "../features/pinterest-agent-premium/pinterest-premium-operations.json";
export { default } from "../features/pinterest-engine/PinterestAgentDashboardPage";
const handlers = createPinterestDashboardHandlers("premium", premiumOperations);
export const loader = (args: LoaderFunctionArgs) => handlers.loader(args);
export const action = (args: ActionFunctionArgs) => handlers.action(args);
