import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  isValidElement,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

export const tabsVariants = cva("min-w-0", {
  variants: {
    variant: {
      underline: "",
      segmented: "",
      pills: "",
      chips: "",
    },
    size: {
      sm: "",
      md: "",
    },
  },
  defaultVariants: { variant: "underline", size: "md" },
});

const tabsListVariants = cva("flex min-w-0 items-center", {
  variants: {
    variant: {
      underline: "flex-wrap gap-2 border-b border-[var(--ui-border)]",
      segmented:
        "flex-wrap gap-1 rounded-[var(--ui-radius-button)] bg-[var(--ui-muted)] p-1",
      pills: "flex-wrap gap-2",
      chips: "flex-nowrap gap-2 overflow-x-auto ui-no-scrollbar",
    },
    scroll: {
      true: "flex-nowrap overflow-x-auto ui-no-scrollbar",
      false: "",
    },
    orientation: {
      horizontal: "",
      vertical: "flex-col flex-nowrap items-stretch",
    },
  },
  defaultVariants: { variant: "underline", scroll: false, orientation: "horizontal" },
});

const tabVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors ui-focus-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        underline:
          "border-b-2 border-transparent text-[var(--ui-muted-foreground)] hover:text-[var(--ui-card-foreground)] data-[state=active]:border-[var(--ui-primary)] data-[state=active]:text-[var(--ui-card-foreground)]",
        segmented:
          "rounded-[var(--ui-radius-button)] text-[var(--ui-muted-foreground)] hover:text-[var(--ui-card-foreground)] data-[state=active]:bg-[var(--ui-card)] data-[state=active]:text-[var(--ui-card-foreground)] data-[state=active]:shadow-[var(--ui-shadow-sm)]",
        pills:
          "rounded-full border border-[var(--ui-border)] text-[var(--ui-muted-foreground)] hover:bg-[var(--ui-muted)] data-[state=active]:border-transparent data-[state=active]:bg-[var(--ui-primary)] data-[state=active]:text-[var(--ui-primary-foreground)]",
        chips:
          "rounded-full bg-[var(--ui-muted)] text-[var(--ui-card-foreground)] hover:text-[var(--ui-primary)] data-[state=active]:bg-[var(--ui-primary)] data-[state=active]:text-[var(--ui-primary-foreground)]",
      },
      size: {
        sm: "min-h-9 px-3 text-sm",
        md: "min-h-11 px-4 text-sm",
      },
    },
    defaultVariants: { variant: "underline", size: "md" },
  },
);

export type TabsVariant = NonNullable<VariantProps<typeof tabsVariants>["variant"]>;
export type TabsSize = NonNullable<VariantProps<typeof tabsVariants>["size"]>;
export type TabsOrientation = "horizontal" | "vertical";
export type TabsActivationMode = "manual" | "automatic";

interface TabsContextValue {
  value: string | undefined;
  setValue: (value: string) => void;
  claimFirstValue: (value: string) => void;
  baseId: string;
  variant: TabsVariant;
  size: TabsSize;
  orientation: TabsOrientation;
  activationMode: TabsActivationMode;
  scroll: boolean;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext(component: string): TabsContextValue {
  const context = useContext(TabsContext);
  if (!context) {
    throw new Error(`<${component}> must be rendered inside <Tabs>.`);
  }
  return context;
}

export interface TabsProps extends HTMLAttributes<HTMLDivElement> {
  variant?: TabsVariant;
  size?: TabsSize;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  orientation?: TabsOrientation;
  activationMode?: TabsActivationMode;
  scroll?: boolean;
}

export const Tabs = forwardRef<HTMLDivElement, TabsProps>(
  (
    {
      variant = "underline",
      size = "md",
      value: valueProp,
      defaultValue,
      onValueChange,
      orientation = "horizontal",
      activationMode = "manual",
      scroll = false,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const baseId = useId();
    const initialValue = defaultValue ?? findFirstTabValue(children);
    const [value, setValue] = useControllableState<string | undefined>({
      prop: valueProp,
      defaultProp: initialValue,
      onChange: onValueChange ? (next) => {
        if (next !== undefined) onValueChange(next);
      } : undefined,
    });
    const valueRef = useRef(value);
    valueRef.current = value;
    const claimedRef = useRef(false);

    const claimFirstValue = useCallback(
      (candidate: string) => {
        if (claimedRef.current) return;
        claimedRef.current = true;
        if (valueRef.current == null) setValue(candidate);
      },
      [setValue],
    );

    return (
      <TabsContext.Provider
        value={{
          value,
          setValue: (next) => setValue(next),
          claimFirstValue,
          baseId,
          variant,
          size,
          orientation,
          activationMode,
          scroll,
        }}
      >
        <div
          ref={ref}
          data-slot="tabs"
          data-variant={variant}
          data-size={size}
          data-orientation={orientation}
          {...props}
          className={cn(tabsVariants({ variant, size }), className)}
        >
          {children}
        </div>
      </TabsContext.Provider>
    );
  },
);
Tabs.displayName = "Tabs";

export interface TabsListProps extends HTMLAttributes<HTMLDivElement> {
  label?: string;
}

export const TabsList = forwardRef<HTMLDivElement, TabsListProps>(
  ({ className, children, label, onClick, onKeyDown, ...props }, ref) => {
    const context = useTabsContext("TabsList");
    const ariaLabel = props["aria-label"] ?? label;
    const scroll = context.scroll || context.variant === "chips";

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;

      const tabs = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])'),
      );
      if (tabs.length === 0) return;

      const currentIndex = tabs.indexOf(document.activeElement as HTMLElement);
      const lastIndex = tabs.length - 1;
      let nextIndex: number | null = null;
      const vertical = context.orientation === "vertical";

      if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = lastIndex;
      else if (!vertical && event.key === "ArrowRight") {
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % tabs.length;
      } else if (!vertical && event.key === "ArrowLeft") {
        nextIndex = currentIndex <= 0 ? lastIndex : currentIndex - 1;
      } else if (vertical && event.key === "ArrowDown") {
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % tabs.length;
      } else if (vertical && event.key === "ArrowUp") {
        nextIndex = currentIndex <= 0 ? lastIndex : currentIndex - 1;
      }

      if (nextIndex === null) return;
      event.preventDefault();
      const nextTab = tabs[nextIndex];
      if (!nextTab) return;
      nextTab.focus();
      if (context.activationMode === "automatic") {
        const nextValue = nextTab.dataset.value;
        if (nextValue) context.setValue(nextValue);
      }
    };

    return (
      <div
        ref={ref}
        role="tablist"
        aria-orientation={context.orientation}
        data-slot="tabs-list"
        data-variant={context.variant}
        data-size={context.size}
        data-scroll={scroll ? "true" : undefined}
        {...props}
        aria-label={ariaLabel}
        className={cn(
          tabsListVariants({
            variant: context.variant,
            scroll,
            orientation: context.orientation,
          }),
          className,
        )}
        onClick={onClick}
        onKeyDown={handleKeyDown}
      >
        {children}
      </div>
    );
  },
);
TabsList.displayName = "TabsList";

export interface TabsTriggerProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value"> {
  value: string;
}

export const TabsTrigger = forwardRef<HTMLButtonElement, TabsTriggerProps>(
  ({ className, children, value, disabled, onClick, ...props }, ref) => {
    const context = useTabsContext("TabsTrigger");
    const selected = context.value === value;
    const claimFirstValue = context.claimFirstValue;

    useEffect(() => {
      claimFirstValue(value);
    }, [claimFirstValue, value]);

    const triggerId = `${context.baseId}-tab-${sanitizeId(value)}`;
    const panelId = `${context.baseId}-panel-${sanitizeId(value)}`;

    return (
      <button
        ref={ref}
        type="button"
        role="tab"
        id={triggerId}
        aria-selected={selected}
        aria-controls={panelId}
        tabIndex={selected ? 0 : -1}
        data-slot="tabs-trigger"
        data-variant={context.variant}
        data-size={context.size}
        data-state={selected ? "active" : "inactive"}
        data-value={value}
        disabled={disabled}
        {...props}
        className={cn(tabVariants({ variant: context.variant, size: context.size }), className)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented && context.value !== value) {
            context.setValue(value);
          }
        }}
      >
        {children}
      </button>
    );
  },
);
TabsTrigger.displayName = "TabsTrigger";

export interface TabsContentProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

export const TabsContent = forwardRef<HTMLDivElement, TabsContentProps>(
  ({ className, children, value, ...props }, ref) => {
    const context = useTabsContext("TabsContent");
    const selected = context.value === value;

    return (
      <div
        ref={ref}
        {...props}
        role="tabpanel"
        id={`${context.baseId}-panel-${sanitizeId(value)}`}
        aria-labelledby={`${context.baseId}-tab-${sanitizeId(value)}`}
        tabIndex={0}
        hidden={!selected}
        data-slot="tabs-content"
        data-state={selected ? "active" : "inactive"}
        className={cn("mt-4 min-w-0 [overflow-wrap:anywhere] ui-focus-ring", className)}
      >
        {children}
      </div>
    );
  },
);
TabsContent.displayName = "TabsContent";

function sanitizeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-");
}

function findFirstTabValue(children: ReactNode): string | undefined {
  let found: string | undefined;

  const visit = (node: ReactNode): void => {
    if (found !== undefined || node == null || typeof node === "boolean") return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isValidElement<{ value?: string; children?: ReactNode }>(node)) return;
    if (node.type === TabsTrigger && typeof node.props.value === "string") {
      found = node.props.value;
      return;
    }
    visit(node.props.children);
  };

  visit(children);
  return found;
}
