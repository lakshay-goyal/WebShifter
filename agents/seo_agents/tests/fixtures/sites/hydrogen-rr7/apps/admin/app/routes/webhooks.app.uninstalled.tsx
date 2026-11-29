import type { ActionFunctionArgs } from "react-router";

export const action = async ({ request }: ActionFunctionArgs) => {
  console.log(`Received webhook ${request.url}`);
  return new Response();
};
