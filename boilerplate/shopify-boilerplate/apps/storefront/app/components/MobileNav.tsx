import { IconButton, Menu, X } from "@agency/components";

import { closeMobileNavDrawer, MOBILE_NAV_DRAWER_ID, openDialogFallback } from "~/lib/cart-drawer";

import { TextLink } from "./ui";

export function MobileNav() {
  return (
    <dialog
      id={MOBILE_NAV_DRAWER_ID}
      className="drawer-left bg-surface text-on-surface"
      aria-labelledby="mobile-nav-title"
      data-testid="mobile-nav"
      closedby="any"
    >
      <div className="flex h-full flex-col">
        <div className="min-h-touch-target relative flex shrink-0 items-center px-4 py-1">
          <span
            className="text-on-surface pointer-events-none absolute left-1/2 -translate-x-1/2 text-sm font-medium"
            id="mobile-nav-title"
            aria-live="polite"
          >
            Mobile navigation
          </span>
          <div className="ms-auto">
            <IconButton
              label="Close"
              variant="quiet"
              size="md"
              commandfor={MOBILE_NAV_DRAWER_ID}
              command="close"
              className="text-on-surface"
              onClick={() => closeMobileNavDrawer()}
            >
              <X className="size-5" aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <nav aria-label="Mobile navigation">
            <ul role="list" className="flex flex-col">
              <li>
                <TextLink
                  to="/collections"
                  variant="navigation"
                  className="min-h-touch-target flex items-center text-xl font-normal hover:no-underline"
                  onClick={() => closeMobileNavDrawer()}
                >
                  Collections
                </TextLink>
              </li>
            </ul>
          </nav>
        </div>
      </div>
    </dialog>
  );
}

export function MobileNavTrigger() {
  return (
    <IconButton
      label="Menu"
      variant="quiet"
      size="md"
      commandfor={MOBILE_NAV_DRAWER_ID}
      command="show-modal"
      className="text-on-surface"
      aria-controls={MOBILE_NAV_DRAWER_ID}
      aria-haspopup="dialog"
      data-testid="nav-trigger"
      onClick={() => openDialogFallback(MOBILE_NAV_DRAWER_ID)}
    >
      <Menu className="size-5" aria-hidden="true" />
    </IconButton>
  );
}
