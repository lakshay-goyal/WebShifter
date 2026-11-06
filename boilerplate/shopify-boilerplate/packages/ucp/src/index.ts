export async function discoverShopifyUcp(domain: string) {
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(domain)) {
    throw new Error('Invalid Shopify domain');
  }
  const response = await fetch(`https://${domain}/.well-known/ucp`, {
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`UCP discovery HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}
