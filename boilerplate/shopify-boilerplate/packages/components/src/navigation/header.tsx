import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useContext,
  useId,
  useState,
  type AnchorHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Menu, X } from "../icons";
import { cn } from "../lib/cn";

export const headerVariants = cva(
  "relative grid w-full min-w-0 border-b border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-card-foreground)]",
  {
    variants: {
      variant: {
        marketplace: "",
        boutique: "",
        minimal: "",
        promo: "",
      },
      sticky: {
        true: "sticky top-0 z-40 shadow-[var(--ui-shadow-sm)]",
        false: "",
      },
    },
    defaultVariants: { variant: "marketplace", sticky: false },
  },
);

const headerBarVariants = cva(
  "flex min-w-0 flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-5",
  {
    variants: {
      variant: {
        marketplace: "min-h-[4.5rem]",
        boutique: "min-h-[5rem]",
        minimal: "min-h-[4rem]",
        promo: "min-h-[4.5rem]",
      },
    },
    defaultVariants: { variant: "marketplace" },
  },
);

export type HeaderVariant = NonNullable<VariantProps<typeof headerVariants>["variant"]>;

interface HeaderContextValue {
  navColumns: boolean;
}

const HeaderContext = createContext<HeaderContextValue>({ navColumns: false });

export interface HeaderProps extends HTMLAttributes<HTMLElement> {
  variant?: HeaderVariant;
  sticky?: boolean;
  dismissible?: boolean;
  navColumns?: boolean;
  logo?: ReactNode;
  navigation?: ReactNode;
  actions?: ReactNode;
  search?: ReactNode;
  cart?: ReactNode;
  announcement?: ReactNode;
  mobileMenu?: ReactNode;
  mobileMenuLabel?: string;
  dismissLabel?: string;
  onAnnouncementDismiss?: () => void;
}

/**
 * Storefront identity plus real navigation links. The component never fetches,
 * routes or owns cart data; each slot is content supplied by the adapter.
 */
export const Header = forwardRef<HTMLElement, HeaderProps>(
  (
    {
      variant = "marketplace",
      sticky = false,
      dismissible = false,
      navColumns = false,
      logo,
      navigation,
      actions,
      search,
      cart,
      announcement,
      mobileMenu,
      mobileMenuLabel = "Open menu",
      dismissLabel = "Dismiss announcement",
      onAnnouncementDismiss,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const [announcementDismissed, setAnnouncementDismissed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const mobilePanelId = useId();
    const inlineNav = variant === "boutique" || variant === "promo";
    const hasAnnouncement = announcement != null && !announcementDismissed;
    const hasMobileMenu = mobileMenu != null;

    return (
      <HeaderContext.Provider value={{ navColumns }}>
        <header
          ref={ref}
          data-slot="header"
          data-variant={variant}
          data-sticky={sticky ? "true" : undefined}
          data-dismissible={dismissible ? "true" : undefined}
          data-columns={navColumns ? "true" : undefined}
          className={cn(headerVariants({ variant, sticky }), className)}
          {...props}
        >
          {hasAnnouncement ? (
            <HeaderAnnouncement
              className={
                variant === "promo"
                  ? "bg-[var(--ui-sale)] text-[var(--ui-sale-foreground)]"
                  : undefined
              }
              dismissLabel={dismissLabel}
              onDismiss={
                dismissible
                  ? () => {
                      setAnnouncementDismissed(true);
                      onAnnouncementDismiss?.();
                    }
                  : undefined
              }
            >
              {announcement}
            </HeaderAnnouncement>
          ) : null}

          <div data-slot="header-bar" className={headerBarVariants({ variant })}>
            {logo}
            {search}
            {inlineNav ? navigation : null}
            <div data-slot="header-actions" className="flex items-center gap-1">
              {actions}
              {cart}
              {hasMobileMenu ? (
                <button
                  type="button"
                  data-slot="header-mobile-menu-trigger"
                  aria-label={mobileMenuLabel}
                  aria-expanded={mobileOpen}
                  aria-controls={mobilePanelId}
                  className="inline-flex size-11 items-center justify-center rounded-full text-[var(--ui-card-foreground)] transition-colors ui-focus-ring hover:bg-[var(--ui-muted)] lg:hidden"
                  onClick={() => setMobileOpen((current) => !current)}
                >
                  {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
                </button>
              ) : null}
            </div>
          </div>

          {!inlineNav && navigation != null ? (
            <div
              data-slot="header-navigation-row"
              className="min-w-0 border-t border-[var(--ui-border)] px-4 sm:px-5"
            >
              {navigation}
            </div>
          ) : null}

          {hasMobileMenu ? (
            <div
              id={mobilePanelId}
              data-slot="header-mobile-menu"
              hidden={!mobileOpen}
              className="border-t border-[var(--ui-border)] p-4 lg:hidden"
            >
              {mobileMenu}
            </div>
          ) : null}

          {children}
        </header>
      </HeaderContext.Provider>
    );
  },
);
Header.displayName = "Header";

export interface HeaderBrandProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
}

export const HeaderBrand = forwardRef<HTMLAnchorElement, HeaderBrandProps>(
  ({ className, children, ...props }, ref) => (
    <a
      ref={ref}
      data-slot="header-brand"
      className={cn(
        "inline-flex max-w-full items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-[var(--ui-radius-sm)] text-xl font-bold tracking-tight text-[var(--ui-card-foreground)] no-underline transition-opacity ui-focus-ring hover:opacity-80",
        className,
      )}
      {...props}
    >
      {children}
    </a>
  ),
);
HeaderBrand.displayName = "HeaderBrand";

export interface HeaderNavProps extends HTMLAttributes<HTMLElement> {
  label?: string;
  columns?: boolean;
}

export const HeaderNav = forwardRef<HTMLElement, HeaderNavProps>(
  ({ className, children, label = "Primary", columns, ...props }, ref) => {
    const context = useContext(HeaderContext);
    const resolvedColumns = columns ?? context.navColumns;
    const ariaLabel = props["aria-label"] ?? label;
    return (
      <nav
        ref={ref}
        data-slot="header-nav"
        data-columns={resolvedColumns ? "true" : undefined}
        {...props}
        aria-label={ariaLabel}
        className={cn("min-w-0", className)}
      >
        <ul
          data-slot="header-nav-list"
          className={cn(
            "m-0 list-none p-0",
            resolvedColumns
              ? "grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] items-start gap-2"
              : "flex flex-wrap items-center gap-1",
          )}
        >
          {children}
        </ul>
      </nav>
    );
  },
);
HeaderNav.displayName = "HeaderNav";

export interface HeaderNavLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  current?: boolean;
}

export const HeaderNavLink = forwardRef<HTMLAnchorElement, HeaderNavLinkProps>(
  ({ className, children, current, ...props }, ref) => (
    <a
      ref={ref}
      data-slot="header-nav-link"
      data-current={current ? "true" : undefined}
      aria-current={props["aria-current"] ?? (current ? "page" : undefined)}
      className={cn(
        "inline-flex min-h-11 items-center rounded-[var(--ui-radius-button)] px-2 py-2 text-sm font-medium text-[var(--ui-card-foreground)] no-underline transition-colors ui-focus-ring hover:text-[var(--ui-primary)] aria-[current=page]:text-[var(--ui-primary)]",
        className,
      )}
      {...props}
    >
      {children}
    </a>
  ),
);
HeaderNavLink.displayName = "HeaderNavLink";

export interface HeaderActionsProps extends HTMLAttributes<HTMLDivElement> {}

export const HeaderActions = forwardRef<HTMLDivElement, HeaderActionsProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="header-actions"
      className={cn("flex items-center gap-1", className)}
      {...props}
    />
  ),
);
HeaderActions.displayName = "HeaderActions";

export interface HeaderAnnouncementProps extends HTMLAttributes<HTMLDivElement> {
  dismissLabel?: string;
  onDismiss?: () => void;
}

export const HeaderAnnouncement = forwardRef<HTMLDivElement, HeaderAnnouncementProps>(
  ({ className, children, dismissLabel = "Dismiss announcement", onDismiss, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="header-announcement"
      className={cn(
        "flex min-h-10 flex-wrap items-center justify-center gap-2 bg-[var(--ui-foreground)] px-4 py-2 pt-[calc(0.5rem_+_env(safe-area-inset-top,0px))] text-center text-sm text-[var(--ui-background)]",
        className,
      )}
      {...props}
    >
      <p data-slot="header-announcement-message" className="m-0">
        {children}
      </p>
      {onDismiss ? (
        <button
          type="button"
          data-slot="header-announcement-dismiss"
          aria-label={dismissLabel}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-current transition-opacity ui-focus-ring hover:opacity-80"
          onClick={onDismiss}
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  ),
);
HeaderAnnouncement.displayName = "HeaderAnnouncement";
