/** Check marketing staff grants, administrator-only operations and authorized dashboard access. */
import { MarketingHistoryRecordRepository } from "./marketing-history-record-repository.server";
export type VerifiedMarketingAdminSession = {
  shop: string;
  isOnline: boolean;
  onlineAccessInfo?: {
    associated_user: { id?: number; account_owner: boolean };
  };
};
export async function requireAuthorizedMarketingDashboardAccess(
  session: VerifiedMarketingAdminSession,
) {
  const user = session.onlineAccessInfo?.associated_user;
  if (!session.isOnline || !user)
    throw new Response("Online marketing access required", { status: 403 });
  if (user.account_owner) return;
  if (
    !user.id ||
    !(await new MarketingHistoryRecordRepository(session.shop).findRecordById(
      `grant:${user.id}`,
    ))
  )
    throw new Response("Marketing access has not been granted", {
      status: 403,
    });
}
export function requireSameOriginMarketingFormPost(request: Request) {
  if (
    request.method !== "POST" ||
    request.headers.get("origin") !== new URL(request.url).origin
  )
    throw new Response("Same-origin POST required", { status: 403 });
}
