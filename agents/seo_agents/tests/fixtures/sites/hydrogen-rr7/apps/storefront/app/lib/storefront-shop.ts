const FALLBACK_SHOP_NAME = "Heeman";

export function getShopNameFromRootMatch(
  rootMatch: { loaderData?: { shopInfo?: { name: string } | null } | null } | null | undefined,
): string {
  return rootMatch?.loaderData?.shopInfo?.name || FALLBACK_SHOP_NAME;
}

/** Formats a document title as `<page> · <shop name>`. */
export function formatPageTitle(page: string, shopName: string): string {
  return `${page} · ${shopName}`;
}
