import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Link } from "../actions";
import { Container } from "../layouts";
import { cn } from "../lib/cn";

const siteFooterVariants = cva(
  "border-t border-[var(--ui-border)] bg-[var(--ui-muted)] text-[var(--ui-foreground)]",
  {
    variants: {
      variant: {
        columns: "py-12",
        minimal: "py-8",
        mega: "py-16",
        newsletter: "py-12",
      },
    },
    defaultVariants: { variant: "columns" },
  },
);

export type SiteFooterVariant = NonNullable<
  VariantProps<typeof siteFooterVariants>["variant"]
>;

export interface SiteFooterLink {
  label: ReactNode;
  href: string;
  external?: boolean;
}

export interface SiteFooterGroup {
  title: string;
  links: readonly SiteFooterLink[];
}

export interface SiteFooterLogo {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface SiteFooterBrand {
  name?: ReactNode;
  /** Structured logo or a caller-rendered mark. */
  logo?: SiteFooterLogo | ReactNode;
  description?: ReactNode;
  href?: string;
}

export interface SiteFooterContact {
  label?: string;
  email?: string;
  phone?: string;
  address?: ReactNode;
}

export interface SiteFooterSocial {
  label: string;
  href: string;
  icon?: ReactNode;
  external?: boolean;
}

export interface SiteFooterProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: SiteFooterVariant;
  brand?: SiteFooterBrand;
  groups?: readonly SiteFooterGroup[];
  contact?: SiteFooterContact;
  social?: readonly SiteFooterSocial[];
  legalLinks?: readonly SiteFooterLink[];
  copyright?: ReactNode;
  /** A real, caller-owned signup form. The footer never submits by itself. */
  newsletter?: ReactNode;
  /** Caller-owned payment marks. The footer only displays reported methods. */
  paymentMethods?: ReactNode;
  socialLabel?: string;
  legalLabel?: string;
  paymentsLabel?: string;
  containerClassName?: string;
}

function isLogo(value: SiteFooterLogo | ReactNode): value is SiteFooterLogo {
  return typeof value === "object" && value !== null && "src" in value;
}

function FooterLinkList({ links }: { links: readonly SiteFooterLink[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {links.map((link, index) => (
        <li key={`${link.href}-${index}`} className="min-w-0">
          <Link
            href={link.href}
            variant="navigation"
            external={link.external}
            className="inline-flex min-h-11 items-center text-sm"
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export const SiteFooter = forwardRef<HTMLElement, SiteFooterProps>(
  (
    {
      className,
      variant = "columns",
      brand,
      groups = [],
      contact,
      social = [],
      legalLinks = [],
      copyright,
      newsletter,
      paymentMethods,
      socialLabel = "Social",
      legalLabel = "Legal",
      paymentsLabel = "Payment methods",
      containerClassName,
      ...props
    },
    ref,
  ) => {
    const logo = brand?.logo;

    const logoNode =
      logo === undefined || logo === null ? null : isLogo(logo) ? (
        <img
          src={logo.src}
          alt={logo.alt}
          width={logo.width}
          height={logo.height}
          loading="lazy"
          decoding="async"
          className="h-9 w-auto max-w-[10rem] object-contain"
        />
      ) : (
        logo
      );

    const identity = (
      <span className="flex min-w-0 items-center gap-3">
        {logoNode}
        {brand?.name !== undefined ? (
          <span className="text-[var(--ui-font-size-lg)] font-semibold leading-tight text-[var(--ui-foreground)]">
            {brand.name}
          </span>
        ) : null}
      </span>
    );

    const contactNode =
      contact !== undefined &&
      (contact.label !== undefined ||
        contact.email !== undefined ||
        contact.phone !== undefined ||
        contact.address !== undefined) ? (
        <div
          data-slot="site-footer-contact"
          className="flex min-w-0 flex-col gap-1 text-sm"
        >
          {contact.label !== undefined ? (
            <p className="m-0 font-semibold text-[var(--ui-foreground)]">
              {contact.label}
            </p>
          ) : null}
          {contact.email !== undefined ? (
            <Link
              href={`mailto:${contact.email}`}
              variant="subtle"
              className="inline-flex min-h-9 w-fit items-center"
            >
              {contact.email}
            </Link>
          ) : null}
          {contact.phone !== undefined ? (
            <Link
              href={`tel:${contact.phone.replace(/[^+\d]/g, "")}`}
              variant="subtle"
              className="inline-flex min-h-9 w-fit items-center"
            >
              {contact.phone}
            </Link>
          ) : null}
          {contact.address !== undefined ? (
            <address className="not-italic text-[var(--ui-muted-foreground)]">
              {contact.address}
            </address>
          ) : null}
        </div>
      ) : null;

    const socialNode =
      social.length > 0 ? (
        <nav aria-label={socialLabel} data-slot="site-footer-social">
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {social.map((item, index) => (
              <li key={`${item.href}-${index}`}>
                <Link
                  href={item.href}
                  external={item.external}
                  variant="navigation"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] px-3 text-sm hover:bg-[var(--ui-background)]"
                >
                  {item.icon !== undefined ? (
                    <span
                      aria-hidden="true"
                      className="inline-flex [&_svg]:size-5"
                    >
                      {item.icon}
                    </span>
                  ) : null}
                  <span className={item.icon !== undefined ? "sr-only" : undefined}>
                    {item.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null;

    const newsletterNode =
      newsletter !== undefined ? (
        <div
          data-slot="site-footer-newsletter"
          className="min-w-0"
        >
          {newsletter}
        </div>
      ) : null;

    const groupNodes = groups.map((group, index) => (
      <nav
        key={`${group.title}-${index}`}
        aria-label={group.title}
        data-slot="site-footer-group"
        className="min-w-0"
      >
        <h2 className="m-0 text-sm font-semibold text-[var(--ui-foreground)]">
          {group.title}
        </h2>
        <div className="mt-3">
          <FooterLinkList links={group.links} />
        </div>
      </nav>
    ));

    const brandColumn = (
      <div
        data-slot="site-footer-brand"
        className="flex min-w-0 flex-col gap-4"
      >
        {brand?.href !== undefined ? (
          <Link
            href={brand.href}
            variant="navigation"
            className="inline-flex w-fit items-center"
          >
            {identity}
          </Link>
        ) : (
          identity
        )}
        {brand?.description !== undefined ? (
          <p className="m-0 max-w-prose text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
            {brand.description}
          </p>
        ) : null}
        {variant === "newsletter" ? null : newsletterNode}
        {contactNode}
        {socialNode}
      </div>
    );

    const main =
      variant === "minimal" ? (
        <div className="flex flex-col gap-8">
          {brandColumn}
          {groupNodes.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {groupNodes}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
          <div
            className={cn(
              "min-w-0",
              variant === "mega" ? "lg:max-w-md" : "lg:max-w-sm",
            )}
          >
            {brandColumn}
          </div>
          {groupNodes.length > 0 ? (
            <div
              className={cn(
                "grid min-w-0 flex-1 gap-8 sm:grid-cols-2",
                variant === "mega" ? "lg:grid-cols-4" : "md:grid-cols-3",
              )}
            >
              {groupNodes}
            </div>
          ) : null}
        </div>
      );

    const newsletterPanel =
      variant === "newsletter" && newsletterNode !== null ? (
        <div
          data-slot="site-footer-newsletter-panel"
          className="rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-background)] p-6 sm:p-8"
        >
          {newsletterNode}
        </div>
      ) : null;

    const paymentsNode =
      paymentMethods !== undefined && paymentMethods !== null ? (
        <div
          data-slot="site-footer-payments"
          aria-label={paymentsLabel}
          className="flex flex-col gap-2 border-t border-[var(--ui-border)] pt-6"
          role="group"
        >
          <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">{paymentsLabel}</p>
          <div className="flex flex-wrap items-center gap-2">{paymentMethods}</div>
        </div>
      ) : null;

    const bottom =
      copyright !== undefined || legalLinks.length > 0 ? (
        <div
          data-slot="site-footer-bottom"
          className="flex flex-col gap-3 border-t border-[var(--ui-border)] pt-6 sm:flex-row sm:items-center sm:justify-between"
        >
          {copyright !== undefined ? (
            <p className="m-0 text-sm text-[var(--ui-muted-foreground)]">
              {copyright}
            </p>
          ) : null}
          {legalLinks.length > 0 ? (
            <nav aria-label={legalLabel}>
              <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0">
                {legalLinks.map((link, index) => (
                  <li key={`${link.href}-${index}`}>
                    <Link
                      href={link.href}
                      variant="subtle"
                      size="sm"
                      external={link.external}
                      className="inline-flex min-h-9 items-center"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      ) : null;

    return (
      <footer
        ref={ref}
        data-slot="site-footer"
        data-variant={variant}
        className={cn(siteFooterVariants({ variant }), className)}
        {...props}
      >
        <Container max="wide" className={cn("flex flex-col gap-10", containerClassName)}>
          {newsletterPanel}
          {main}
          {paymentsNode}
          {bottom}
        </Container>
      </footer>
    );
  },
);
SiteFooter.displayName = "SiteFooter";

export { siteFooterVariants };
