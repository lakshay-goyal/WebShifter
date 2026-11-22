import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { createPinterestDashboardHandlers } from "../features/pinterest-agent/pinterest-dashboard-request-handlers.server";
export { default } from "../features/pinterest-agent/PinterestAgentDashboardPage";
export const loader = (args: LoaderFunctionArgs) =>
  createPinterestDashboardHandlers("premium").loader(args);
export const action = (args: ActionFunctionArgs) =>
  createPinterestDashboardHandlers("premium").action(args);
