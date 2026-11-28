/**
 * Full-shape fake of apps/admin/app/shopify.server for mock.module. Bun shares one module registry across
 * test files, so a partial mock leaks into later files and breaks named imports (`unauthenticated`,
 * `authenticate.webhook`, ...). Every mock of shopify.server must go through this helper.
 */
type AnyFn = (...args: any[]) => any;
const unexpected = (name: string) => async () => {
  throw new Error(`Unexpected ${name} call in test`);
};

export function shopifyServerMock(
  overrides: {
    authenticate?: Record<string, unknown>;
    unauthenticated?: Record<string, unknown>;
    [key: string]: unknown;
  } = {},
) {
  const { authenticate = {}, unauthenticated = {}, ...rest } = overrides;
  return {
    default: {},
    authenticate: {
      admin: unexpected("authenticate.admin") as AnyFn,
      webhook: unexpected("authenticate.webhook") as AnyFn,
      public: {},
      flow: {},
      ...authenticate,
    },
    unauthenticated: { admin: unexpected("unauthenticated.admin") as AnyFn, ...unauthenticated },
    apiVersion: "2026-10",
    login: unexpected("login"),
    registerWebhooks: async () => {},
    sessionStorage: {},
    addDocumentResponseHeaders: () => {},
    ...rest,
  };
}
