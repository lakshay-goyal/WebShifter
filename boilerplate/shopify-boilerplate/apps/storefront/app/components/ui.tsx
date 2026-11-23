import {
  buttonVariants,
  cn,
  Container,
  iconButtonVariants,
  linkVariants,
  type ButtonShape,
  type ButtonSize,
  type ButtonVariant,
  type ContainerProps,
  type IconButtonShape,
  type IconButtonSize,
  type IconButtonVariant,
  type LinkSize,
  type LinkTone,
  type LinkVariant,
} from "@agency/components";
import { forwardRef, type AnchorHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router";

/*
 * Thin adapters that pair `@agency/components` recipes with React Router's
 * client-side navigation. The design system owns the visuals; these wrappers
 * only translate `to` -> `href` so links stay SPA navigations.
 */

export interface PageContainerProps extends ContainerProps {}

/** Wide page container that keeps the storefront's `px-margin` gutter. */
export const PageContainer = forwardRef<HTMLElement, PageContainerProps>(
  ({ className, ...props }, ref) => (
    <Container
      ref={ref}
      max="wide"
      gutter="none"
      className={cn("px-margin!", className)}
      {...props}
    />
  ),
);
PageContainer.displayName = "PageContainer";

function canonicalLinkSize(size: LinkSize | undefined) {
  if (size === "small") return "sm" as const;
  if (size === "medium") return "md" as const;
  return size;
}

function canonicalButtonVariant(variant: ButtonVariant | undefined) {
  if (variant === "default") return "primary" as const;
  if (variant === "destructive") return "danger" as const;
  return variant;
}

function canonicalButtonSize(size: ButtonSize | undefined) {
  if (size === "small") return "sm" as const;
  if (size === "medium") return "md" as const;
  if (size === "large") return "lg" as const;
  return size;
}

function canonicalIconSize(size: IconButtonSize | undefined) {
  if (size === "small") return "sm" as const;
  if (size === "large") return "lg" as const;
  return size;
}

export interface TextLinkProps extends LinkProps {
  variant?: LinkVariant;
  size?: LinkSize;
  tone?: LinkTone;
  current?: boolean;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
}

export const TextLink = forwardRef<HTMLAnchorElement, TextLinkProps>(
  ({ className, variant, size, tone, current, startIcon, endIcon, children, ...props }, ref) => (
    <Link
      ref={ref}
      data-slot="text-link"
      data-current={current ? "true" : undefined}
      aria-current={current ? "page" : undefined}
      className={cn(linkVariants({ variant, size: canonicalLinkSize(size), tone }), className)}
      {...props}
    >
      {startIcon ? (
        <span className="mr-1 inline-flex" aria-hidden="true">
          {startIcon}
        </span>
      ) : null}
      {startIcon || endIcon ? <span className="min-w-0">{children}</span> : children}
      {endIcon ? (
        <span className="ml-1 inline-flex" aria-hidden="true">
          {endIcon}
        </span>
      ) : null}
    </Link>
  ),
);
TextLink.displayName = "TextLink";

export interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  block?: boolean;
  iconOnly?: boolean;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
}

export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      shape,
      block,
      iconOnly,
      startIcon,
      endIcon,
      children,
      ...props
    },
    ref,
  ) => (
    <Link
      ref={ref}
      data-slot="button-link"
      data-variant={canonicalButtonVariant(variant)}
      data-size={canonicalButtonSize(size)}
      className={cn(
        buttonVariants({
          variant: canonicalButtonVariant(variant),
          size: canonicalButtonSize(size),
          shape,
          block,
          iconOnly,
        }),
        className,
      )}
      {...props}
    >
      {startIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {startIcon}
        </span>
      ) : null}
      <span className="min-w-0">{children}</span>
      {endIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {endIcon}
        </span>
      ) : null}
    </Link>
  ),
);
ButtonLink.displayName = "ButtonLink";

export interface ButtonAnchorProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  block?: boolean;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
}

export const ButtonAnchor = forwardRef<HTMLAnchorElement, ButtonAnchorProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      shape,
      block,
      startIcon,
      endIcon,
      children,
      ...props
    },
    ref,
  ) => (
    <a
      ref={ref}
      data-slot="button-anchor"
      data-variant={canonicalButtonVariant(variant)}
      data-size={canonicalButtonSize(size)}
      className={cn(
        buttonVariants({
          variant: canonicalButtonVariant(variant),
          size: canonicalButtonSize(size),
          shape,
          block,
        }),
        className,
      )}
      {...props}
    >
      {startIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {startIcon}
        </span>
      ) : null}
      <span className="min-w-0">{children}</span>
      {endIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {endIcon}
        </span>
      ) : null}
    </a>
  ),
);
ButtonAnchor.displayName = "ButtonAnchor";

export interface IconLinkProps extends LinkProps {
  /** Required accessible name. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  shape?: IconButtonShape;
  badge?: ReactNode;
  icon?: ReactNode;
}

export const IconLink = forwardRef<HTMLAnchorElement, IconLinkProps>(
  (
    { className, label, variant = "quiet", size = "md", shape = "square", badge, icon, children, ...props },
    ref,
  ) => {
    const resolvedSize = canonicalIconSize(size);
    return (
      <Link
        ref={ref}
        data-slot="icon-link"
        data-variant={variant}
        data-size={resolvedSize}
        data-shape={shape}
        aria-label={label}
        className={cn(
          iconButtonVariants({ variant, size: resolvedSize, shape, iconSize: resolvedSize }),
          className,
        )}
        {...props}
      >
        <span className="inline-flex items-center justify-center" aria-hidden="true">
          {icon ?? children}
        </span>
        {badge ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -end-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-[var(--ui-radius-full)] bg-[var(--ui-primary)] px-1 text-[0.625rem] font-semibold leading-none text-[var(--ui-primary-foreground)]"
          >
            {badge}
          </span>
        ) : null}
      </Link>
    );
  },
);
IconLink.displayName = "IconLink";
