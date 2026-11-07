import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

export const tooltipContentVariants = cva(
  "pointer-events-none absolute z-50 max-w-[65vw] rounded-[var(--ui-radius-md)] px-3 py-2 text-xs leading-snug",
  {
    variants: {
      variant: {
        surface:
          "border border-[var(--ui-border)] bg-[var(--ui-popover)] text-[var(--ui-popover-foreground)] shadow-[var(--ui-shadow-md)]",
        contrast:
          "border border-transparent bg-[var(--ui-foreground)] text-[var(--ui-background)] shadow-[var(--ui-shadow-lg)]",
        compact:
          "border border-[var(--ui-border)] bg-[var(--ui-popover)] p-2 text-[var(--ui-popover-foreground)] shadow-[var(--ui-shadow-md)]",
      },
      placement: {
        top: "bottom-full start-0 mb-2",
        bottom: "top-full start-0 mt-2",
        start: "end-full top-1/2 me-2 [translate:0_-50%]",
        end: "start-full top-1/2 ms-2 [translate:0_-50%]",
      },
    },
    defaultVariants: { variant: "surface", placement: "bottom" },
  },
);

export type TooltipVariant = NonNullable<VariantProps<typeof tooltipContentVariants>["variant"]>;
export type TooltipPlacement = NonNullable<
  VariantProps<typeof tooltipContentVariants>["placement"]
>;

interface TooltipContextValue {
  open: boolean;
  variant: TooltipVariant;
  placement: TooltipPlacement;
  triggerId: string;
  contentId: string;
}

const TooltipContext = createContext<TooltipContextValue | null>(null);

function useTooltipContext(component: string): TooltipContextValue {
  const context = useContext(TooltipContext);
  if (!context) {
    throw new Error(`<${component}> must be rendered inside <Tooltip>.`);
  }
  return context;
}

export interface TooltipProps extends HTMLAttributes<HTMLDivElement> {
  variant?: TooltipVariant;
  placement?: TooltipPlacement;
  /** Delay before the bubble appears, in milliseconds. */
  delay?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Supplemental text for an already named control. Opening is a real
 * hover/focus interaction with an optional delay; Escape dismisses without
 * bubbling to a parent dialog and touch input falls back to focus.
 */
export const Tooltip = forwardRef<HTMLDivElement, TooltipProps>(
  (
    {
      variant = "surface",
      placement = "bottom",
      delay = 200,
      open: openProp,
      defaultOpen = false,
      onOpenChange,
      className,
      children,
      onPointerEnter,
      onPointerLeave,
      onFocus,
      onBlur,
      onKeyDown,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const [open, setOpen] = useControllableState({
      prop: openProp,
      defaultProp: defaultOpen,
      onChange: onOpenChange,
    });
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hoveredRef = useRef(false);
    const focusedRef = useRef(false);
    const dismissedRef = useRef(false);
    const openRef = useRef(open);
    openRef.current = open;

    const clearTimer = useCallback(() => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }, []);

    useEffect(() => clearTimer, [clearTimer]);

    const show = useCallback(() => {
      if (dismissedRef.current) return;
      clearTimer();
      if (delay > 0) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          setOpen(true);
        }, delay);
      } else {
        setOpen(true);
      }
    }, [clearTimer, delay, setOpen]);

    const hide = useCallback(() => {
      clearTimer();
      setOpen(false);
    }, [clearTimer, setOpen]);

    return (
      <TooltipContext.Provider
        value={{
          open,
          variant,
          placement,
          triggerId: `${generatedId}-trigger`,
          contentId: `${generatedId}-content`,
        }}
      >
        <div
          ref={ref}
          data-slot="tooltip"
          data-state={open ? "open" : "closed"}
          className={cn("relative inline-flex max-w-full", className)}
          onPointerEnter={(event) => {
            onPointerEnter?.(event);
            if (event.pointerType === "touch") return;
            hoveredRef.current = true;
            show();
          }}
          onPointerLeave={(event) => {
            onPointerLeave?.(event);
            // On touch, focus owns the tooltip; a synthetic pointerleave
            // must not close what the tap's focus just opened.
            if (event.pointerType === "touch") return;
            hoveredRef.current = false;
            if (!focusedRef.current) dismissedRef.current = false;
            hide();
          }}
          onFocus={(event) => {
            onFocus?.(event);
            focusedRef.current = true;
            show();
          }}
          onBlur={(event) => {
            onBlur?.(event);
            focusedRef.current = false;
            if (!hoveredRef.current) dismissedRef.current = false;
            hide();
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.key === "Escape" && openRef.current) {
              // Escape closes the bubble only; keep a parent dialog open.
              event.preventDefault();
              event.stopPropagation();
              dismissedRef.current = true;
              hide();
            }
          }}
          {...props}
        >
          {children}
        </div>
      </TooltipContext.Provider>
    );
  },
);
Tooltip.displayName = "Tooltip";

export interface TooltipTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const TooltipTrigger = forwardRef<HTMLButtonElement, TooltipTriggerProps>(
  ({ className, type = "button", children, ...props }, ref) => {
    const { triggerId, contentId } = useTooltipContext("TooltipTrigger");
    return (
      <button
        ref={ref}
        type={type}
        id={triggerId}
        data-slot="tooltip-trigger"
        aria-describedby={contentId}
        className={cn(
          "inline-flex min-h-11 max-w-full items-center gap-1 rounded-[var(--ui-radius-button)] text-start ui-focus-ring",
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);
TooltipTrigger.displayName = "TooltipTrigger";

export interface TooltipContentProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: TooltipVariant;
  placement?: TooltipPlacement;
  children?: ReactNode;
}

export const TooltipContent = forwardRef<HTMLSpanElement, TooltipContentProps>(
  (
    { className, variant: variantProp, placement: placementProp, children, style, ...props },
    ref,
  ) => {
    const context = useTooltipContext("TooltipContent");
    const variant = variantProp ?? context.variant;
    const placement = placementProp ?? context.placement;
    const width =
      variant === "compact" ? "w-[min(14rem,65vw)]" : "w-[min(18rem,65vw)]";

    return (
      // The inline opacity gate keeps the CSS hover rule from bypassing the
      // configured delay while a closed bubble stays non-interactive.
      <span
        ref={ref}
        {...props}
        id={context.contentId}
        role="tooltip"
        data-slot="tooltip-content"
        data-variant={variant}
        data-placement={placement}
        data-open={context.open ? "true" : "false"}
        data-state={context.open ? "open" : "closed"}
        className={cn(tooltipContentVariants({ variant, placement }), width, className)}
        style={{ opacity: context.open ? undefined : 0, ...style }}
      >
        {children}
      </span>
    );
  },
);
TooltipContent.displayName = "TooltipContent";
