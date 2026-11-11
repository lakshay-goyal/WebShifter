import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
/** Scaffold guard: real service logic and idempotency must replace this rejection. */
export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  await authenticate.flow(request);
  return Response.json(
    {
      message:
        "This template Flow action has no configured business service. Implement and verify the selected action before enabling its workflow.",
    },
    { status: 422 },
  );
}
