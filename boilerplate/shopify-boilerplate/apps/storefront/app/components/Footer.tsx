import type { StorefrontShop } from "~/lib/storefront-shop";

import { PaymentMethodIcon } from "./PaymentMethodIcon";
import { PageContainer, TextLink } from "./ui";

export function Footer({ shopInfo }: { shopInfo: StorefrontShop }) {
  return (
    <footer className="w-full">
      <PageContainer>
        <div
          className={`border-border grid grid-cols-1 gap-8 border-t py-12 text-sm md:grid-cols-2 ${shopInfo.paymentMethods.length > 0 ? "lg:grid-cols-3" : ""}`}
        >
          <div className="min-w-0 wrap-anywhere">
            <h2 className="type-body-sm text-on-surface mb-4 font-medium">{shopInfo.name}</h2>
          </div>
          <nav aria-labelledby="footer-customer-care-heading">
            <h2
              className="type-body-sm text-on-surface mb-4 font-medium"
              id="footer-customer-care-heading"
            >
              Customer care
            </h2>
            <ul role="list" className="flex flex-col gap-2">
              <li>
                <TextLink
                  to="/search"
                  variant="navigation"
                  className="min-h-touch-target text-on-surface-secondary hover:text-on-surface inline-flex items-center text-sm font-normal hover:no-underline"
                >
                  Search
                </TextLink>
              </li>
              <li>
                <TextLink
                  to="/account"
                  variant="navigation"
                  className="min-h-touch-target text-on-surface-secondary hover:text-on-surface inline-flex items-center text-sm font-normal hover:no-underline"
                >
                  Account
                </TextLink>
              </li>
            </ul>
          </nav>
          {shopInfo.paymentMethods.length > 0 ? (
            <div>
              <h2
                id="footer-payment-methods-heading"
                className="type-body-sm text-on-surface mb-4 font-medium"
              >
                Payment methods
              </h2>
              <ul
                role="list"
                aria-labelledby="footer-payment-methods-heading"
                className="flex flex-wrap items-center gap-2"
              >
                {shopInfo.paymentMethods.map((method) => (
                  <li key={method} className="max-w-full">
                    <PaymentMethodIcon method={method} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </PageContainer>
    </footer>
  );
}
