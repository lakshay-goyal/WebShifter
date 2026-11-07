import {
  emailValidator,
  hasFormErrors,
  normalizeEmail,
  required,
  validateForm,
  type FormErrors,
} from "@agency/commerce-core";

export interface NewsletterValues {
  email: string;
  [key: string]: string;
}

export function validateNewsletter(values: NewsletterValues): FormErrors<NewsletterValues> {
  return validateForm(values, {
    email: [required("Enter your email address."), emailValidator()],
  });
}

export function isNewsletterValid(values: NewsletterValues): boolean {
  return !hasFormErrors(validateNewsletter(values));
}

export class NewsletterSubmitError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "NewsletterSubmitError";
    this.status = status;
  }
}

export interface SubscribeOptions {
  /** Real client-owned signup endpoint. */
  endpoint: string;
  email: string;
  /** Extra hidden fields (locale, consent, source, etc.). */
  fields?: Readonly<Record<string, string>>;
  headers?: Readonly<Record<string, string>>;
  /** Accept any 2xx by default. */
  acceptedStatuses?: readonly number[];
  fetchImpl?: typeof fetch;
}

/**
 * Posts a newsletter signup as JSON and never treats a non-2xx response as a
 * success. Web APIs only, so it runs in Oxygen and the browser.
 */
export async function subscribeToNewsletter({
  endpoint,
  email,
  fields = {},
  headers = {},
  acceptedStatuses,
  fetchImpl = fetch,
}: SubscribeOptions): Promise<Response> {
  const normalized = normalizeEmail(email);
  if (!isNewsletterValid({ email: normalized })) {
    throw new NewsletterSubmitError("Enter a valid email address.");
  }

  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ ...fields, email: normalized }),
  });

  const accepted = acceptedStatuses ?? [200, 201, 202, 204];
  if (!accepted.includes(response.status) && !response.ok) {
    throw new NewsletterSubmitError("Subscription failed.", response.status);
  }
  return response;
}
