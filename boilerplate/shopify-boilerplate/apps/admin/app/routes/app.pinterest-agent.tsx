import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { createPinterestDashboardHandlers } from "../features/pinterest-agent/pinterest-dashboard-request-handlers.server";
export { default } from "../features/pinterest-agent/PinterestAgentDashboardPage";
export const loader = (args: LoaderFunctionArgs) =>
  createPinterestDashboardHandlers("launch").loader(args);
export const action = (args: ActionFunctionArgs) =>
  createPinterestDashboardHandlers("launch").action(args);
