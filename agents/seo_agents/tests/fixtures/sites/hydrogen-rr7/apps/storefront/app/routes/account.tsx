import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";
import type { Route } from "./+types/account";

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [{ title: formatPageTitle("Account", shopName) }];
}

export default function Page() {
  return (
    <main>
      <h1>Your account</h1>
    </main>
  );
}
