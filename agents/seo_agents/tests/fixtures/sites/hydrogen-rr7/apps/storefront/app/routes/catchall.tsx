import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/catchall";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Page not found", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Page not found</h1>
    </main>
  );
}
