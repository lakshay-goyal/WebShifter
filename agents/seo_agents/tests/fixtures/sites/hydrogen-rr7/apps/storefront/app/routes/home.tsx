import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/home";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Home", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Built for the long ride</h1>
    </main>
  );
}
