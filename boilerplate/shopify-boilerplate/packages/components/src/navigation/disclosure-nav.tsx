import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useContext,
  useRef,
  type AnchorHTMLAttributes,
  type DetailsHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { ChevronDown } from "../icons";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

export const disclosureNavVariants = cva("group min-w-0 [overflow-wrap:anywhere]", {
  variants: {
    variant: {
      bordered: "rounded-[var(--ui-radius-button)] border border-[var(--ui-border)] p-4",
      soft: "rounded-[var(--ui-radius-button)] border border-transparent bg-[var(--ui-muted)] p-4",
      rail: "border-s-2 border-[var(--ui-primary)] ps-4",
      columns: "p-0",
    },
    set: {
      true: "grid gap-2",
      false: "",
    },
  },
  defaultVariants: { variant: "bordered", set: false },
});

export type DisclosureNavVariant = NonNullable<
  VariantProps<typeof disclosureNavVariants>["variant"]
>;

interface DisclosureNavContextValue {
  open: boolean;
  variant: DisclosureNavVariant;
}

const DisclosureNavContext = createContext<DisclosureNavContextValue>({
  open: false,
  variant: "bordered",
});

export interface DisclosureNavProps
  extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "open"> {
  variant?: DisclosureNavVariant;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  openPreview?: boolean;
  set?: boolean;
}

/**
 * Native `<details>` disclosure navigation. The browser owns expansion and
 * keyboard activation; the only scripted behaviour is Escape closing the group
 * and returning focus to the summary.
 */
export const DisclosureNav = forwardRef<HTMLDetailsElement, DisclosureNavProps>(
  (
    {
      variant = "bordered",
      open: openProp,
      defaultOpen = false,
      onOpenChange,
      openPreview = false,
      set = false,
      className,
      children,
      onToggle,
      onKeyDown,
      ...props
    },
    ref,
  ) => {
    const detailsRef = useRef<HTMLDetailsElement | null>(null);
    const [open, setOpen] = useControllableState({
      prop: openProp,
      defaultProp: defaultOpen,
      onChange: onOpenChange,
    });

    return (
      <DisclosureNavContext.Provider value={{ open, variant }}>
        <details
          ref={(node) => {
            detailsRef.current = node;
            assignRef(ref, node);
          }}
          data-slot="disclosure-nav"
          data-variant={variant}
          data-set={set ? "true" : undefined}
          data-open={openPreview ? "true" : undefined}
          data-state={open ? "open" : "closed"}
          open={open}
          className={cn(disclosureNavVariants({ variant, set }), className)}
          onToggle={(event) => {
            const next = event.currentTarget.open;
            if (next !== open) setOpen(next);
            onToggle?.(event);
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented) return;
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              detailsRef.current
                ?.querySelector<HTMLElement>(":scope > summary")
                ?.focus();
              setOpen(false);
            }
          }}
          {...props}
        >
          {children}
        </details>
      </DisclosureNavContext.Provider>
    );
  },
);
DisclosureNav.displayName = "DisclosureNav";

export interface DisclosureNavTriggerProps extends HTMLAttributes<HTMLElement> {}

export const DisclosureNavTrigger = forwardRef<HTMLElement, DisclosureNavTriggerProps>(
  ({ className, children, ...props }, ref) => {
    const { open, variant } = useContext(DisclosureNavContext);
    return (
      <summary
        ref={ref}
        data-slot="disclosure-nav-trigger"
        data-state={open ? "open" : "closed"}
        className={cn(
          "flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-semibold text-[var(--ui-card-foreground)] transition-colors ui-focus-ring hover:text-[var(--ui-primary)] [&::-webkit-details-marker]:hidden",
          open ? "text-[var(--ui-primary)]" : undefined,
          variant === "columns"
            ? "border-b border-[var(--ui-border)] pb-2"
            : undefined,
          className,
        )}
        {...props}
      >
        <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 transition-transform",
            open ? "rotate-180" : undefined,
          )}
        />
      </summary>
    );
  },
);
DisclosureNavTrigger.displayName = "DisclosureNavTrigger";

export interface DisclosureNavContentProps extends HTMLAttributes<HTMLDivElement> {}

export const DisclosureNavContent = forwardRef<HTMLDivElement, DisclosureNavContentProps>(
  ({ className, children, ...props }, ref) => {
    const { variant } = useContext(DisclosureNavContext);
    return (
      <div
        ref={ref}
        data-slot="disclosure-nav-content"
        className={cn(
          "mt-2 border-t border-[var(--ui-border)] pt-2",
          variant === "columns" ? "border-[var(--ui-border)]" : undefined,
          className,
        )}
        {...props}
      >
        <ul
          data-slot="disclosure-nav-list"
          className={cn(
            "m-0 grid list-none gap-1 p-0",
            variant === "columns"
              ? "grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-x-3"
              : undefined,
          )}
        >
          {children}
        </ul>
      </div>
    );
  },
);
DisclosureNavContent.displayName = "DisclosureNavContent";

export interface DisclosureNavItemProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  children?: ReactNode;
}

export const DisclosureNavItem = forwardRef<HTMLAnchorElement, DisclosureNavItemProps>(
  ({ className, children, ...props }, ref) => (
    <li data-slot="disclosure-nav-item" className="min-w-0">
      <a
        ref={ref}
        data-slot="disclosure-nav-link"
        className={cn(
          "flex min-h-11 items-center rounded-[var(--ui-radius-sm)] px-2 text-sm text-[var(--ui-card-foreground)] no-underline transition-colors ui-focus-ring hover:bg-[var(--ui-muted)] hover:text-[var(--ui-primary)] [overflow-wrap:anywhere]",
          className,
        )}
        {...props}
      >
        {children}
      </a>
    </li>
  ),
);
DisclosureNavItem.displayName = "DisclosureNavItem";

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}
