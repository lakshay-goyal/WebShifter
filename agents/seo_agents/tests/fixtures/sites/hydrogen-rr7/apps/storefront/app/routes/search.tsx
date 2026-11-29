import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/search";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Search", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Search the catalogue</h1>
    </main>
  );
}
