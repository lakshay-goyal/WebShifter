import {
  Container,
  Header as SiteHeader,
  HeaderNav,
  Search,
  ShoppingBag,
  User,
} from "@agency/components";
import { useState } from "react";
import { Link } from "react-router";

import { useCart } from "~/lib/cart";
import { CART_DRAWER_ID, SEARCH_DRAWER_ID, openDialogFromLinkClick } from "~/lib/cart-drawer";
import type { StorefrontShop } from "~/lib/storefront-shop";

import { MobileNav, MobileNavTrigger } from "./MobileNav";
import { IconLink, TextLink } from "./ui";

function cartCountLabel(count: number) {
  return count === 1 ? "Cart (1 item)" : `Cart (${count} items)`;
}

function liveCartCountLabel(count: number) {
  return count === 1 ? "1 item in cart" : `${count} items in cart`;
}

function displayCount(count: number) {
  return count > 99 ? "99+" : String(count);
}

export function Header({ shopInfo }: { shopInfo: StorefrontShop }) {
  const totalQuantity = useCart((state) => state.data.totalQuantity);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const logo = shopInfo.logo;

  return (
    <SiteHeader
      variant="promo"
      sticky
      className="border-border bg-surface shadow-none! [&>[data-slot=header-bar]]:mx-auto [&>[data-slot=header-bar]]:h-16 [&>[data-slot=header-bar]]:min-h-0 [&>[data-slot=header-bar]]:w-full [&>[data-slot=header-bar]]:max-w-page [&>[data-slot=header-bar]]:flex-nowrap [&>[data-slot=header-bar]]:gap-2 [&>[data-slot=header-bar]]:px-margin [&>[data-slot=header-bar]]:py-0"
      logo={
        <Container
          max="full"
          gutter="none"
          className="mx-0 flex min-w-0 flex-1 items-center gap-2 pe-3 md:max-w-48 md:flex-none md:pe-0"
        >
          <div className="-ms-2 shrink-0 md:hidden" data-hamburger-wrapper>
            <MobileNavTrigger />
          </div>
          <Link
            to="/"
            aria-label={shopInfo.name}
            title={shopInfo.name}
            className="text-on-surface focus-visible:outline-accent inline-flex max-w-48 min-w-0 items-center rounded-sm text-lg font-medium no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {logo && failedLogoUrl !== logo.url ? (
              <img
                src={logo.url}
                alt={logo.altText ?? shopInfo.name}
                width={logo.width ?? undefined}
                height={logo.height ?? undefined}
                className="h-auto max-h-10 w-auto max-w-full object-contain"
                ref={(img) => {
                  if (img?.complete && img.naturalWidth === 0) setFailedLogoUrl(logo.url);
                }}
                onError={() => setFailedLogoUrl(logo.url)}
              />
            ) : (
              <span className="line-clamp-2 leading-tight wrap-anywhere">{shopInfo.name}</span>
            )}
          </Link>
        </Container>
      }
      search={
        <form
          action="/search"
          method="get"
          role="search"
          aria-label="Search"
          className="mx-auto hidden w-full max-w-md min-w-0 md:block"
        >
          <div className="relative">
            <Search
              className="text-on-surface-secondary pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="header-search"
              type="search"
              name="q"
              placeholder="Search products"
              aria-label="Search products"
              className="border-border-strong bg-surface text-on-surface h-11 w-full rounded-full border py-2 ps-9 pe-4 text-sm"
            />
          </div>
        </form>
      }
      navigation={
        <HeaderNav
          label="Main navigation"
          className="mx-8 hidden min-w-0 flex-1 items-center overflow-x-auto md:flex [&>ul]:items-center [&>ul]:gap-8"
        >
          <li>
            <TextLink
              to="/collections"
              variant="navigation"
              className="shrink-0 text-sm font-normal whitespace-nowrap hover:no-underline"
            >
              Collections
            </TextLink>
          </li>
        </HeaderNav>
      }
      actions={
        <>
          <IconLink
            to="/search"
            label="Search"
            variant="quiet"
            className="text-on-surface md:hidden"
            aria-controls={SEARCH_DRAWER_ID}
            aria-haspopup="dialog"
            data-testid="search-trigger"
            onClick={(event) => openDialogFromLinkClick(event, SEARCH_DRAWER_ID)}
          >
            <Search className="size-5" aria-hidden="true" />
          </IconLink>
          <IconLink
            to="/account"
            label="Account"
            variant="quiet"
            className="text-on-surface"
          >
            <User className="size-5" aria-hidden="true" />
          </IconLink>
          <IconLink
            to="/cart"
            label={cartCountLabel(totalQuantity)}
            variant="quiet"
            className="text-on-surface"
            badge={totalQuantity > 0 ? displayCount(totalQuantity) : undefined}
            aria-controls={CART_DRAWER_ID}
            aria-haspopup="dialog"
            data-testid="cart-trigger"
            onClick={(event) => openDialogFromLinkClick(event, CART_DRAWER_ID)}
          >
            <ShoppingBag className="size-5" aria-hidden="true" />
          </IconLink>
          <span aria-live="polite" aria-atomic="true" className="sr-only">
            {liveCartCountLabel(totalQuantity)}
          </span>
        </>
      }
    >
      <MobileNav />
    </SiteHeader>
  );
}
