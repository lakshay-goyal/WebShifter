/** One-time launch plugin route: the engine workspace driven by the launch operation catalog. */
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { createPinterestDashboardHandlers } from "../features/pinterest-engine/pinterest-dashboard-request-handlers.server";
import launchOperations from "../features/pinterest-agent/pinterest-launch-operations.json";
export { default } from "../features/pinterest-engine/PinterestAgentDashboardPage";
const handlers = createPinterestDashboardHandlers("launch", launchOperations);
export const loader = (args: LoaderFunctionArgs) => handlers.loader(args);
export const action = (args: ActionFunctionArgs) => handlers.action(args);
