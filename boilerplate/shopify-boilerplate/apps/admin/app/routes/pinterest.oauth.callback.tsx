/** Top-level (non-embedded) Pinterest OAuth redirect target registered in the client's Pinterest app. */
import type { LoaderFunctionArgs } from "react-router";
import { completePinterestOAuthCallback } from "../features/agency-setup/agency-setup-request-handlers.server";
export const loader = ({ request }: LoaderFunctionArgs) => completePinterestOAuthCallback(request);
