import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type HTMLAttributes,
  type ImgHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

type ImageStatus = "loading" | "loaded" | "error";

interface AvatarContextValue {
  status: ImageStatus;
  setStatus: (status: ImageStatus) => void;
}

const AvatarContext = createContext<AvatarContextValue | null>(null);

const avatarVariants = cva(
  "relative inline-flex shrink-0 select-none items-center justify-center bg-[var(--ui-muted)] font-medium text-[var(--ui-muted-foreground)]",
  {
    variants: {
      variant: {
        circle: "rounded-[var(--ui-radius-full)]",
        square: "rounded-[var(--ui-radius-md)]",
        group: "rounded-[var(--ui-radius-full)]",
      },
      size: {
        xs: "size-[1.5rem] text-[0.625rem]",
        sm: "size-8 text-[0.6875rem]",
        md: "size-12 text-[var(--ui-font-size-sm)]",
        lg: "size-16 text-[var(--ui-font-size-md)]",
        xl: "size-20 text-[var(--ui-font-size-lg)]",
      },
    },
    defaultVariants: { variant: "circle", size: "md" },
  },
);

const statusVariants = cva(
  "absolute -bottom-0.5 -right-0.5 box-content size-2.5 rounded-[var(--ui-radius-full)] ring-2 ring-[var(--ui-card)]",
  {
    variants: {
      status: {
        online: "bg-[var(--ui-success)]",
        away: "bg-[var(--ui-warning)]",
        busy: "bg-[var(--ui-danger)]",
        offline: "bg-[var(--ui-muted-foreground)]",
      },
    },
  },
);

export interface AvatarProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof avatarVariants> {
  status?: "online" | "away" | "busy" | "offline";
  /** Convenience alias for the stacked group composition. */
  stack?: boolean;
}

/**
 * Derive up to two initials from a display name. Optional helper for the
 * common image-fallback case.
 */
export function getInitials(name: string, max = 2): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const initials = parts
    .slice(0, max)
    .map((part) => Array.from(part)[0] ?? "")
    .join("");
  return initials.toLocaleUpperCase();
}

export const Avatar = forwardRef<HTMLSpanElement, AvatarProps>(
  ({ className, variant, size, status, stack, children, ...props }, ref) => {
    const [statusState, setStatusState] = useState<ImageStatus>("loading");
    const setStatus = useCallback((next: ImageStatus) => setStatusState(next), []);
    const contextValue = useMemo(
      () => ({ status: statusState, setStatus }),
      [statusState, setStatus],
    );

    return (
      <span
        ref={ref}
        data-slot="avatar"
        data-variant={variant ?? "circle"}
        data-size={size ?? "md"}
        data-status={status}
        data-stack={stack ? "true" : undefined}
        className={cn(avatarVariants({ variant, size }), className)}
        {...props}
      >
        <AvatarContext.Provider value={contextValue}>{children}</AvatarContext.Provider>
        {status ? (
          <span
            aria-hidden="true"
            data-slot="avatar-status"
            data-status={status}
            className={statusVariants({ status })}
          />
        ) : null}
      </span>
    );
  },
);
Avatar.displayName = "Avatar";

export interface AvatarImageProps extends ImgHTMLAttributes<HTMLImageElement> {}

export const AvatarImage = forwardRef<HTMLImageElement, AvatarImageProps>(
  ({ className, src, onLoad, onError, ...props }, ref) => {
    const context = useContext(AvatarContext);
    const [errored, setErrored] = useState(false);
    const setAvatarStatus = context?.setStatus;

    useEffect(() => {
      setErrored(false);
      setAvatarStatus?.("loading");
    }, [src, setAvatarStatus]);

    return (
      <img
        ref={ref}
        src={src}
        data-slot="avatar-image"
        data-state={errored ? "error" : context?.status ?? "loading"}
        className={cn(
          "absolute inset-0 size-full rounded-[inherit] object-cover data-[state=error]:hidden",
          className,
        )}
        onLoad={(event) => {
          setErrored(false);
          context?.setStatus("loaded");
          onLoad?.(event);
        }}
        onError={(event) => {
          setErrored(true);
          context?.setStatus("error");
          onError?.(event);
        }}
        {...props}
      />
    );
  },
);
AvatarImage.displayName = "AvatarImage";

export interface AvatarFallbackProps extends HTMLAttributes<HTMLSpanElement> {}

export const AvatarFallback = forwardRef<HTMLSpanElement, AvatarFallbackProps>(
  ({ className, children, ...props }, ref) => {
    const context = useContext(AvatarContext);
    const hidden = context?.status === "loaded";

    if (hidden) return null;

    return (
      <span
        ref={ref}
        data-slot="avatar-fallback"
        data-state={context?.status ?? "loading"}
        className={cn(
          "inline-flex size-full items-center justify-center rounded-[inherit] text-center leading-none",
          className,
        )}
        {...props}
      >
        {children}
      </span>
    );
  },
);
AvatarFallback.displayName = "AvatarFallback";

const avatarGroupVariants = cva(
  "flex items-center [&>[data-slot=avatar]]:ring-2 [&>[data-slot=avatar]]:ring-[var(--ui-background)] [&>[data-slot=avatar-more]]:ring-2 [&>[data-slot=avatar-more]]:ring-[var(--ui-background)] [&>*:not(:first-child)]:-ml-3",
  {
    variants: {
      size: {
        xs: "[--ui-avatar-group-size:1.5rem]",
        sm: "[--ui-avatar-group-size:2rem]",
        md: "[--ui-avatar-group-size:3rem]",
        lg: "[--ui-avatar-group-size:4rem]",
        xl: "[--ui-avatar-group-size:5rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export interface AvatarGroupProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof avatarGroupVariants> {
  /** Extra chip that closes the row, for example "+3". */
  more?: ReactNode;
  /** Accessible name for the count chip, for example "and 3 more people". */
  moreLabel?: string;
  /** Accessible name for the whole stack when it stands alone. */
  label?: string;
}

export const AvatarGroup = forwardRef<HTMLDivElement, AvatarGroupProps>(
  ({ className, size, more, moreLabel, label, children, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="avatar-group"
      data-variant="group"
      data-size={size ?? "md"}
      role={label ? "img" : undefined}
      aria-label={label}
      className={cn(avatarGroupVariants({ size }), className)}
      {...props}
    >
      {children}
      {more !== undefined ? (
        <span
          data-slot="avatar-more"
          className="inline-flex size-[var(--ui-avatar-group-size,3rem)] shrink-0 items-center justify-center rounded-[var(--ui-radius-full)] bg-[var(--ui-muted)] text-[var(--ui-font-size-sm)] font-medium tabular-nums text-[var(--ui-muted-foreground)]"
        >
          {more}
          {moreLabel ? <span className="sr-only"> {moreLabel}</span> : null}
        </span>
      ) : null}
    </div>
  ),
);
AvatarGroup.displayName = "AvatarGroup";

export { avatarVariants, avatarGroupVariants };
