import {
  SiteFooter,
  type SiteFooterContact,
  type SiteFooterGroup,
  type SiteFooterLink,
  type SiteFooterSocial,
  type SiteFooterVariant,
} from "@agency/components";
import type { ReactNode } from "react";

import { PaymentMethodIcon } from "~/components/PaymentMethodIcon";
import type { StorefrontShop } from "~/lib/storefront-shop";

export interface FooterSectionProps {
  shopInfo: StorefrontShop;
  variant?: SiteFooterVariant;
  groups?: readonly SiteFooterGroup[];
  legalLinks?: readonly SiteFooterLink[];
  social?: readonly SiteFooterSocial[];
  contact?: SiteFooterContact;
  newsletter?: ReactNode;
  copyright?: ReactNode;
  brandDescription?: ReactNode;
  brandHref?: string;
  showPaymentMethods?: boolean;
  paymentsLabel?: string;
  socialLabel?: string;
  legalLabel?: string;
  className?: string;
  containerClassName?: string;
}

/**
 * Footer adapter that turns store identity + caller config into the shared
 * `SiteFooter` pattern. Link groups, legal copy, socials, newsletter and
 * payment visibility are all caller-owned.
 */
export function FooterSection({
  shopInfo,
  variant = "columns",
  groups = [],
  legalLinks = [],
  social = [],
  contact,
  newsletter,
  copyright,
  brandDescription,
  brandHref = "/",
  showPaymentMethods = true,
  paymentsLabel = "Payment methods",
  socialLabel,
  legalLabel,
  className,
  containerClassName,
}: FooterSectionProps) {
  const paymentMethods =
    showPaymentMethods && shopInfo.paymentMethods.length > 0
      ? shopInfo.paymentMethods.map((method) => (
          <PaymentMethodIcon key={method} method={method} />
        ))
      : undefined;

  return (
    <SiteFooter
      variant={variant}
      className={className}
      brand={{
        name: shopInfo.name,
        logo: shopInfo.logo
          ? {
              src: shopInfo.logo.url,
              alt: shopInfo.logo.altText ?? shopInfo.name,
              width: shopInfo.logo.width ?? undefined,
              height: shopInfo.logo.height ?? undefined,
            }
          : undefined,
        description: brandDescription,
        href: brandHref,
      }}
      groups={groups}
      legalLinks={legalLinks}
      social={social}
      contact={contact}
      newsletter={newsletter}
      copyright={copyright}
      paymentMethods={paymentMethods}
      paymentsLabel={paymentsLabel}
      socialLabel={socialLabel}
      legalLabel={legalLabel}
      containerClassName={containerClassName}
    />
  );
}
