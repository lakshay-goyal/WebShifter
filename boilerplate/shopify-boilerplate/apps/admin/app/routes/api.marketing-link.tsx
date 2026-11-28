import type { ActionFunctionArgs } from "react-router";
import { MarketingHistoryRecordRepository } from "../features/marketing-history/marketing-history-record-repository.server";
import { createExpiringWhatsAppAccountLinkCode } from "../features/marketing-history/whatsapp-customer-account-linking.server";
import { readSignedEmailStorefrontRequest } from "../features/email-marketing/email-storefront-signed-request.server";
/** Storefront server → one-time WhatsApp account-link code, signed with the shop's bridge secret. */
export async function action({ request }: ActionFunctionArgs) {
  const signed = await readSignedEmailStorefrontRequest(request, 4096);
  if (!signed.ok) return signed.response;
  const { shop } = signed;
  const input = signed.payload as {
    shop?: string;
    timestamp?: number;
    customerId?: string;
  };
  try {
    if (
      !input ||
      input.shop !== shop ||
      !Number.isSafeInteger(input.timestamp) ||
      Math.abs(Date.now() - Number(input.timestamp)) > 300_000
    )
      return new Response(null, { status: 400 });
    return Response.json(
      await createExpiringWhatsAppAccountLinkCode(
        new MarketingHistoryRecordRepository(shop),
        input.customerId as string,
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if ((error as Error).message === "Invalid customer")
      return new Response(null, { status: 400 });
    if ((error as Error).message.includes("one minute"))
      return new Response(null, { status: 429 });
    throw error;
  }
}
