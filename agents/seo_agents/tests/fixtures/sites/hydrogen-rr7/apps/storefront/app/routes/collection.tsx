import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/collection";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Collection", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Collection</h1>
    </main>
  );
}
