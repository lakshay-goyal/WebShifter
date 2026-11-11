import type { StoreSettings } from "@agency/commerce-core";
import { FooterSection } from "./sections/footer-section";
import type { StorefrontShop } from "~/lib/storefront-shop";
export function Footer({
  shopInfo,
  settings,
  navigation,
}: {
  shopInfo: StorefrontShop;
  settings: StoreSettings;
  navigation: readonly { title: string; url: string }[];
}) {
  return (
    <FooterSection
      shopInfo={shopInfo}
      brandDescription={settings.brand_description}
      groups={[
        {
          title: settings.footer_heading,
          links: navigation.map((item) => ({
            label: item.title,
            href: item.url,
          })),
        },
      ]}
      className="bg-surface"
      containerClassName="px-margin!"
    />
  );
}
