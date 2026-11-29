import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/cart";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Cart", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Your cart</h1>
    </main>
  );
}
