import { timingSafeEqual } from "node:crypto";
import type { ActionFunctionArgs } from "react-router";
import { workAutomation } from "../lib/email-automation.server";

export async function action({ request }: ActionFunctionArgs) {
  const secret = process.env.EMAIL_AUTOMATION_WORKER_SECRET;
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (!secret || request.method !== "POST" || Buffer.byteLength(token) !== Buffer.byteLength(secret) || !timingSafeEqual(Buffer.from(token), Buffer.from(secret))) return new Response(null, { status: 401 });
  return Response.json(await workAutomation());
}
