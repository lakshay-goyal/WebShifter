import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/collections";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Collections", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>All collections</h1>
    </main>
  );
}
