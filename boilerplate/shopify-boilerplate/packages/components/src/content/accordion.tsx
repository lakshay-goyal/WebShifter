import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  type HTMLAttributes,
  type ToggleEvent,
} from "react";
import { ChevronDown } from "../icons";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

type AccordionValue = string | string[] | null;

const accordionVariants = cva("w-full", {
  variants: {
    variant: {
      divided: "divide-y divide-[var(--ui-border)] border-y border-[var(--ui-border)]",
      boxed: "space-y-2",
      soft: "space-y-2",
      plain: "",
    },
  },
  defaultVariants: { variant: "divided" },
});

interface AccordionContextValue {
  variant: NonNullable<VariantProps<typeof accordionVariants>["variant"]>;
  sign: "default" | "chevron" | "plus";
  openValues: string[];
  toggle: (value: string, next: boolean) => void;
}

const AccordionContext = createContext<AccordionContextValue | null>(null);

interface AccordionItemContextValue {
  open: boolean;
}

const AccordionItemContext = createContext<AccordionItemContextValue | null>(null);

function normalizeOpen(value: AccordionValue | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null) return [];
  return Array.isArray(value) ? value : [value];
}

export interface AccordionProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof accordionVariants> {
  /** Controlled list of open item values. A string is treated as one value. */
  open?: AccordionValue;
  defaultOpen?: AccordionValue;
  onOpenChange?: (open: string[]) => void;
  /** Native details elements are independent by default; set false for one-at-a-time. */
  allowMultiple?: boolean;
  sign?: "default" | "chevron" | "plus";
}

export const Accordion = forwardRef<HTMLDivElement, AccordionProps>(
  (
    {
      className,
      variant,
      open,
      defaultOpen,
      onOpenChange,
      allowMultiple = true,
      sign = "default",
      ...props
    },
    ref,
  ) => {
    const [openValues, setOpenValues] = useControllableState<string[]>({
      prop: normalizeOpen(open),
      defaultProp: normalizeOpen(defaultOpen) ?? [],
      onChange: onOpenChange,
    });

    const toggle = useCallback(
      (value: string, next: boolean) => {
        setOpenValues((previous) => {
          if (!next) return previous.filter((item) => item !== value);
          if (allowMultiple) {
            return previous.includes(value) ? previous : [...previous, value];
          }
          return [value];
        });
      },
      [allowMultiple, setOpenValues],
    );

    const contextValue = useMemo<AccordionContextValue>(
      () => ({
        variant: variant ?? "divided",
        sign,
        openValues,
        toggle,
      }),
      [variant, sign, openValues, toggle],
    );

    return (
      <AccordionContext.Provider value={contextValue}>
        <div
          ref={ref}
          data-slot="accordion"
          data-variant={variant ?? "divided"}
          data-sign={sign}
          className={cn(accordionVariants({ variant }), className)}
          {...props}
        />
      </AccordionContext.Provider>
    );
  },
);
Accordion.displayName = "Accordion";

function useAccordionContext(): AccordionContextValue {
  const context = useContext(AccordionContext);
  if (!context) {
    throw new Error("AccordionItem and its parts must be rendered inside an Accordion.");
  }
  return context;
}

export interface AccordionItemProps extends HTMLAttributes<HTMLDetailsElement> {
  /** Stable value used by the root open/defaultOpen state. */
  value?: string;
  onOpenChange?: (open: boolean) => void;
}

export const AccordionItem = forwardRef<HTMLDetailsElement, AccordionItemProps>(
  ({ className, value, onOpenChange, onToggle, children, ...props }, ref) => {
    const context = useAccordionContext();
    const generated = useId();
    const itemValue = value ?? generated;
    const isOpen = context.openValues.includes(itemValue);
    const detailsRef = useRef<HTMLDetailsElement | null>(null);

    useEffect(() => {
      const node = detailsRef.current;
      if (node && node.open !== isOpen) node.open = isOpen;
    }, [isOpen]);

    const handleToggle = (event: ToggleEvent<HTMLDetailsElement>) => {
      const next = event.currentTarget.open;
      context.toggle(itemValue, next);
      onOpenChange?.(next);
      onToggle?.(event);
    };

    const itemContext = useMemo<AccordionItemContextValue>(() => ({ open: isOpen }), [isOpen]);

    return (
      <details
        ref={(node) => {
          detailsRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        open={isOpen}
        data-slot="accordion-item"
        data-state={isOpen ? "open" : "closed"}
        data-variant={context.variant}
        className={cn(
          "group",
          context.variant === "boxed" &&
            "rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-[var(--ui-card)]",
          context.variant === "soft" && "rounded-[var(--ui-radius-md)] bg-[var(--ui-muted)]",
          className,
        )}
        onToggle={handleToggle}
        {...props}
      >
        <AccordionItemContext.Provider value={itemContext}>
          {children}
        </AccordionItemContext.Provider>
      </details>
    );
  },
);
AccordionItem.displayName = "AccordionItem";

export interface AccordionTriggerProps extends HTMLAttributes<HTMLElement> {
  /** Replaces the decorative sign inside the summary. */
  sign?: "default" | "chevron" | "plus";
}

function AccordionSign({ sign }: { sign: "default" | "chevron" | "plus" }) {
  if (sign === "plus") {
    return (
      <span
        aria-hidden="true"
        data-slot="accordion-sign"
        data-sign="plus"
        className="relative inline-flex size-6 shrink-0 items-center justify-center rounded-[var(--ui-radius-full)] text-[var(--ui-muted-foreground)] transition-colors group-hover:text-[var(--ui-primary)]"
      >
        <span className="absolute h-0.5 w-3 rounded-[var(--ui-radius-full)] bg-current" />
        <span className="absolute h-3 w-0.5 rounded-[var(--ui-radius-full)] bg-current transition-transform duration-[var(--ui-duration)] group-data-[state=open]:scale-y-0" />
      </span>
    );
  }

  const chevron = (
    <ChevronDown
      aria-hidden="true"
      className="size-4 shrink-0 transition-transform duration-[var(--ui-duration)] group-data-[state=open]:rotate-180"
    />
  );

  return (
    <span
      aria-hidden="true"
      data-slot="accordion-sign"
      data-sign={sign}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center text-[var(--ui-muted-foreground)] transition-colors group-hover:text-[var(--ui-primary)]",
        sign === "chevron" && "rounded-[var(--ui-radius-full)] bg-[var(--ui-muted)]",
      )}
    >
      {chevron}
    </span>
  );
}

export const AccordionTrigger = forwardRef<HTMLElement, AccordionTriggerProps>(
  ({ className, sign, children, ...props }, ref) => {
    const context = useAccordionContext();
    const item = useContext(AccordionItemContext);
    const resolvedSign = sign ?? context.sign;

    return (
      <summary
        ref={ref}
        data-slot="accordion-trigger"
        data-state={item?.open ? "open" : "closed"}
        className={cn(
          "ui-focus-ring flex w-full cursor-pointer list-none items-start justify-between gap-4 text-left font-semibold text-[var(--ui-foreground)] transition-colors hover:text-[var(--ui-primary)] [&::-webkit-details-marker]:hidden",
          context.variant === "divided" && "px-1 py-4",
          (context.variant === "boxed" || context.variant === "soft") && "px-4 py-3",
          context.variant === "plain" && "px-0 py-2",
          className,
        )}
        {...props}
      >
        <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{children}</span>
        <AccordionSign sign={resolvedSign} />
      </summary>
    );
  },
);
AccordionTrigger.displayName = "AccordionTrigger";

export interface AccordionContentProps extends HTMLAttributes<HTMLDivElement> {}

export const AccordionContent = forwardRef<HTMLDivElement, AccordionContentProps>(
  ({ className, children, ...props }, ref) => {
    const context = useAccordionContext();
    const item = useContext(AccordionItemContext);

    return (
      <div
        ref={ref}
        data-slot="accordion-content"
        data-state={item?.open ? "open" : "closed"}
        className={cn(
          "min-w-0 break-words text-[var(--ui-font-size-sm)] leading-relaxed text-[var(--ui-muted-foreground)] [overflow-wrap:anywhere] [&>*:last-child]:mb-0",
          context.variant === "divided" && "px-1 pb-4",
          (context.variant === "boxed" || context.variant === "soft") && "px-4 pb-4",
          context.variant === "plain" && "px-0 pb-2",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  },
);
AccordionContent.displayName = "AccordionContent";

export { accordionVariants };
export type { AccordionContextValue, AccordionValue };
