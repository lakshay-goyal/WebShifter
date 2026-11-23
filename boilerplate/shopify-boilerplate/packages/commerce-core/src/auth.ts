export type AuthStatus = "signed-in" | "signed-out" | "unavailable" | "error";

export interface RedirectOptions {
  /** Path used when the candidate is missing or unsafe. */
  defaultPath?: string;
  /** Login path that must not become the return target. */
  loginPath?: string;
  returnToParam?: string;
  /** Reject paths that already contain the login path to avoid OAuth loops. */
  preventLoginLoop?: boolean;
}

const UNSAFE_CHARACTERS = /[\u0000-\u001f\u007f\\]/;

/**
 * Accepts only same-origin, absolute-path redirects. This blocks the common
 * `//evil.example`, backslash and encoded-scheme open-redirect variants.
 */
export function isSafeRedirectPath(
  candidate: string | null | undefined,
  options: RedirectOptions = {},
): candidate is string {
  if (!candidate) return false;
  if (!candidate.startsWith("/") || candidate.startsWith("//")) return false;
  if (UNSAFE_CHARACTERS.test(candidate)) return false;

  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return false;
  }
  if (decoded.startsWith("//") || UNSAFE_CHARACTERS.test(decoded)) return false;

  const loginPath = options.loginPath ?? "/account/login";
  if ((options.preventLoginLoop ?? true) && isSamePath(candidate, loginPath)) return false;

  return true;
}

function isSamePath(a: string, b: string): boolean {
  const pathOf = (value: string) => value.split(/[?#]/)[0]?.replace(/\/$/, "") || "/";
  return pathOf(a) === pathOf(b);
}

export function safeRedirectPath(
  candidate: string | null | undefined,
  options: RedirectOptions = {},
): string {
  const fallback = options.defaultPath ?? "/";
  return isSafeRedirectPath(candidate, options) ? candidate : fallback;
}

/** Builds a login link that preserves the page the buyer wanted. */
export function buildLoginHref(
  loginPath: string,
  returnTo: string | null | undefined,
  options: RedirectOptions = {},
): string {
  const target = safeRedirectPath(returnTo, {
    ...options,
    defaultPath: options.defaultPath ?? "/",
  });
  const param = options.returnToParam ?? "return_to";
  const separator = loginPath.includes("?") ? "&" : "?";
  return `${loginPath}${separator}${encodeURIComponent(param)}=${encodeURIComponent(target)}`;
}

export function readReturnTo(
  searchParams: URLSearchParams,
  options: RedirectOptions = {},
): string {
  return safeRedirectPath(
    searchParams.get(options.returnToParam ?? "return_to"),
    options,
  );
}

export function getCustomerDisplayName(customer: {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  emailAddress?: { emailAddress?: string | null } | null;
}): string {
  const name = [customer.firstName, customer.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  if (name) return name;
  const email = customer.email?.trim() || customer.emailAddress?.emailAddress?.trim();
  return email || "Customer";
}

export function getInitials(value: string, maxLetters = 2): string {
  const parts = value
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "";
  return parts
    .slice(0, maxLetters)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function resolveAuthStatus(input: {
  configured: boolean;
  hasAccessToken: boolean;
  failed?: boolean;
}): AuthStatus {
  if (!input.configured) return "unavailable";
  if (input.failed) return "error";
  return input.hasAccessToken ? "signed-in" : "signed-out";
}
