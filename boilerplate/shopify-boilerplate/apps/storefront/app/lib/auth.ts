import { buildLoginHref } from "@agency/commerce-core";
import { redirect } from "react-router";

import type { CustomerAccount } from "~/lib/customer-account";

export {
  buildLoginHref,
  getCustomerDisplayName,
  getInitials,
  isSafeRedirectPath,
  resolveAuthStatus,
  safeRedirectPath,
  type AuthStatus,
} from "@agency/commerce-core";

export type CustomerSessionState =
  | { status: "unavailable" }
  | { status: "signed-out"; loginFailed: boolean }
  | { status: "signed-in"; accessToken: string }
  | { status: "error"; message: string };

/**
 * Single source of truth for "is this buyer signed in?". It handles the
 * unavailable (no Customer Accounts config), signed-out, signed-in and refresh
 * error states without leaking tokens into loader data.
 */
export async function resolveCustomerSession(
  customerAccount: CustomerAccount | null,
  request: Request,
  options: { errorMessage?: string } = {},
): Promise<CustomerSessionState> {
  if (!customerAccount) return { status: "unavailable" };

  const searchParams = new URL(request.url).searchParams;
  try {
    const accessToken = await customerAccount.session.getOrRefreshAccessToken(
      customerAccount.sessionManager,
      customerAccount.requestContext,
    );
    if (!accessToken) {
      return {
        status: "signed-out",
        loginFailed: searchParams.get("login") === "failed",
      };
    }
    return { status: "signed-in", accessToken };
  } catch {
    return {
      status: "error",
      message:
        options.errorMessage ?? "We couldn't load your account. Try again later.",
    };
  }
}

export interface RequireCustomerOptions {
  loginPath?: string;
  returnTo?: string;
  /** Set false to return the state instead of redirecting. */
  redirect?: boolean;
}

/** Redirects signed-out buyers to login while preserving a safe return path. */
export async function requireCustomerSession(
  customerAccount: CustomerAccount | null,
  request: Request,
  options: RequireCustomerOptions = {},
): Promise<Extract<CustomerSessionState, { status: "signed-in" }> | CustomerSessionState> {
  const state = await resolveCustomerSession(customerAccount, request);
  if (state.status === "signed-in" || options.redirect === false) return state;

  const url = new URL(request.url);
  const loginPath = options.loginPath ?? "/account/login";
  const returnTo = options.returnTo ?? `${url.pathname}${url.search}`;
  throw redirect(buildLoginHref(loginPath, returnTo));
}
