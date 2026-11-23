import {expect, test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {createCartServerHandlers} from '../../apps/storefront/node_modules/@shopify/hydrogen';

test('SSR uses the request-bound cart reader selected by middleware', () => {
  const root = readFileSync(new URL('../../apps/storefront/app/root.tsx', import.meta.url), 'utf8');
  expect(root).toContain('context.get(cartReaderContext)()');
  expect(root).toContain('context.set(cartReaderContext');
  expect(root).not.toContain('cartHandlers.get({ storefrontClient, request })');
});

test('coordinated Hydrogen cart GET preserves authenticated checkout for SSR', async () => {
  const sessionManager = {};
  const requestContext = {};
  let observed: unknown[] = [];
  const handlers = createCartServerHandlers({customerSession: {
    isLoggedIn: async (...args: unknown[]) => { observed = args; return true; },
  } as any});
  const result = await handlers.get({
    request: new Request('https://review.invalid/?cartId=gid://shopify/Cart/test'),
    storefrontClient: {graphql: async () => ({data: {cart: {id: 'test', checkoutUrl: 'https://checkout.example/checkouts/test'}}, headers: new Headers()})} as any,
    sessionManager: sessionManager as any,
    requestContext: requestContext as any,
  });
  expect(observed).toEqual([sessionManager, requestContext]);
  expect(new URL(result.data.cart!.checkoutUrl).searchParams.get('logged_in')).toBe('true');
});
