import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/product";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Product", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Product details</h1>
    </main>
  );
}
