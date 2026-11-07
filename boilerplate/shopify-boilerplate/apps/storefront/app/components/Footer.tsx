import { FooterSection } from "./sections/footer-section";
import type { StorefrontShop } from "~/lib/storefront-shop";

export function Footer({ shopInfo }: { shopInfo: StorefrontShop }) {
  return (
    <FooterSection
      shopInfo={shopInfo}
      className="bg-surface"
      containerClassName="px-margin!"
      groups={[
        {
          title: "Customer care",
          links: [
            { label: "Search", href: "/search" },
            { label: "Account", href: "/account" },
          ],
        },
      ]}
    />
  );
}
