import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useId,
  useEffect,
  useState,
  type DialogHTMLAttributes,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { X } from "../icons";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";
import { useNativeDialog } from "./use-native-dialog";

export type DrawerVariant = "end" | "start" | "bottom" | "filter" | "cart" | "full";
export type DrawerSize = "sm" | "md" | "lg";
export type DrawerSide = "end" | "start" | "bottom" | "full";

export function getDrawerSide(variant: DrawerVariant): DrawerSide {
  if (variant === "start") return "start";
  if (variant === "bottom" || variant === "filter" || variant === "cart") return "bottom";
  if (variant === "full") return "full";
  return "end";
}

export const drawerPanelVariants = cva(
  "relative flex h-full w-full flex-col overflow-y-auto bg-[var(--ui-popover)] p-5 text-[var(--ui-popover-foreground)] shadow-[var(--ui-shadow-lg)]",
  {
    variants: {
      side: {
        end: "border-s border-[var(--ui-border)]",
        start: "border-e border-[var(--ui-border)]",
        bottom:
          "h-auto rounded-t-[var(--ui-radius-card)] border-t border-[var(--ui-border)]",
        full: "border-0",
      },
    },
    defaultVariants: { side: "end" },
  },
);

const widthBySize: Record<DrawerSize, string> = {
  sm: "w-[min(20rem,100%)]",
  md: "w-[min(26rem,100%)]",
  lg: "w-[min(32rem,100%)]",
};

const heightBySize: Record<DrawerSize, string> = {
  sm: "max-h-[60dvh]",
  md: "max-h-[80dvh]",
  lg: "max-h-[92dvh]",
};

interface DrawerContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  titleId: string;
  descriptionId: string;
  hasDescription: boolean;
  registerDescription: (present: boolean) => void;
  variant: DrawerVariant;
  size: DrawerSize | undefined;
  side: DrawerSide;
}

const DrawerContext = createContext<DrawerContextValue | null>(null);

function useDrawerContext(component: string): DrawerContextValue {
  const context = useContext(DrawerContext);
  if (!context) {
    throw new Error(`<${component}> must be rendered inside <Drawer>.`);
  }
  return context;
}

export interface DrawerProps {
  variant?: DrawerVariant;
  size?: DrawerSize;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  titleId?: string;
  descriptionId?: string;
  children?: ReactNode;
}

export function Drawer({
  variant = "end",
  size,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  titleId,
  descriptionId,
  children,
}: DrawerProps) {
  const generatedId = useId();
  const [hasDescription, registerDescription] = useState(false);
  const [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen,
    onChange: onOpenChange,
  });

  return (
    <DrawerContext.Provider
      value={{
        open,
        setOpen,
        titleId: titleId ?? `${generatedId}-title`,
        descriptionId: descriptionId ?? `${generatedId}-description`,
        hasDescription,
        registerDescription,
        variant,
        size,
        side: getDrawerSide(variant),
      }}
    >
      {children}
    </DrawerContext.Provider>
  );
}
Drawer.displayName = "Drawer";

export interface DrawerTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const DrawerTrigger = forwardRef<HTMLButtonElement, DrawerTriggerProps>(
  ({ className, onClick, type = "button", disabled, children, ...props }, ref) => {
    const { open, setOpen } = useDrawerContext("DrawerTrigger");
    return (
      <button
        ref={ref}
        type={type}
        data-slot="drawer-trigger"
        data-state={open ? "open" : "closed"}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--ui-radius-button)] border border-[var(--ui-border)] bg-[var(--ui-card)] px-4 py-2.5 text-sm font-medium text-[var(--ui-card-foreground)] transition-colors ui-focus-ring hover:bg-[var(--ui-muted)] disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(true);
        }}
        {...props}
      >
        {children}
      </button>
    );
  },
);
DrawerTrigger.displayName = "DrawerTrigger";

export interface DrawerContentProps
  extends Omit<DialogHTMLAttributes<HTMLDialogElement>, "open" | "children"> {
  variant?: DrawerVariant;
  size?: DrawerSize;
  children?: ReactNode;
  showClose?: boolean;
  closeLabel?: string;
}

export const DrawerContent = forwardRef<HTMLDialogElement, DrawerContentProps>(
  (
    {
      variant: variantProp,
      size: sizeProp,
      className,
      children,
      showClose = true,
      closeLabel = "Close drawer",
      onCancel,
      onClose,
      onClick,
      ...props
    },
    ref,
  ) => {
    const context = useDrawerContext("DrawerContent");
    const variant = variantProp ?? context.variant;
    const explicitSize = sizeProp ?? context.size;
    const size = explicitSize ?? "md";
    const side = getDrawerSide(variant);
    const { dialogRef, handlers } = useNativeDialog({
      open: context.open,
      onOpenChange: context.setOpen,
    });

    const setRefs = useCallback(
      (node: HTMLDialogElement | null) => {
        dialogRef.current = node;
        assignRef(ref, node);
      },
      [dialogRef, ref],
    );

    const width =
      variant === "full"
        ? "w-full"
        : explicitSize
          ? widthBySize[explicitSize]
          : variant === "cart"
            ? "w-[min(25rem,95%)]"
            : variant === "filter"
              ? "w-[min(28rem,90%)]"
              : widthBySize.md;

    const placement =
      side === "bottom"
        ? "mt-auto h-auto"
        : side === "full"
          ? "m-0 h-[100dvh] w-full"
          : cn("h-[100dvh]", side === "end" ? "ms-auto" : "me-auto");

    return (
      <dialog
        ref={setRefs}
        data-slot="drawer"
        data-variant={variant}
        data-size={size}
        data-state={context.open ? "open" : "closed"}
        aria-labelledby={context.titleId}
        aria-describedby={context.hasDescription ? context.descriptionId : undefined}
        className={cn("ui-drawer m-0 bg-transparent p-0", width, placement, className)}
        onCancel={(event) => {
          onCancel?.(event);
          if (!event.defaultPrevented) handlers.onCancel(event);
        }}
        onClose={(event) => {
          handlers.onClose();
          onClose?.(event);
        }}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) handlers.onClick(event);
        }}
        {...props}
      >
        <div
          data-slot="drawer-panel"
          data-side={side}
          data-variant={variant}
          data-size={size}
          className={cn(
            drawerPanelVariants({ side }),
            side === "bottom" ? heightBySize[size] : undefined,
          )}
        >
          {side === "bottom" ? (
            <div
              aria-hidden="true"
              data-slot="drawer-handle"
              className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-[var(--ui-border)]"
            />
          ) : null}
          {children}
          {showClose ? (
            <DrawerClose
              aria-label={closeLabel}
              className="absolute end-4 top-4 inline-flex size-9 items-center justify-center rounded-[var(--ui-radius-button)] text-[var(--ui-muted-foreground)] transition-colors hover:bg-[var(--ui-muted)] hover:text-[var(--ui-card-foreground)]"
            >
              <X className="size-4" />
            </DrawerClose>
          ) : null}
        </div>
      </dialog>
    );
  },
);
DrawerContent.displayName = "DrawerContent";

export interface DrawerHeaderProps extends HTMLAttributes<HTMLDivElement> {}

export const DrawerHeader = forwardRef<HTMLDivElement, DrawerHeaderProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="drawer-header"
      className={cn(
        "sticky top-0 z-10 -mx-5 flex flex-none items-start justify-between gap-4 border-b border-[var(--ui-border)] bg-[var(--ui-popover)] px-5 py-4 pe-16",
        className,
      )}
      {...props}
    />
  ),
);
DrawerHeader.displayName = "DrawerHeader";

export interface DrawerTitleProps extends Omit<HTMLAttributes<HTMLHeadingElement>, "id"> {}

export const DrawerTitle = forwardRef<HTMLHeadingElement, DrawerTitleProps>(
  ({ className, ...props }, ref) => {
    const { titleId } = useDrawerContext("DrawerTitle");
    return (
      <h2
        ref={ref}
        id={titleId}
        data-slot="drawer-title"
        className={cn(
          "m-0 text-lg font-semibold leading-tight text-[var(--ui-card-foreground)]",
          className,
        )}
        {...props}
      />
    );
  },
);
DrawerTitle.displayName = "DrawerTitle";

export interface DrawerDescriptionProps
  extends Omit<HTMLAttributes<HTMLParagraphElement>, "id"> {}

export const DrawerDescription = forwardRef<HTMLParagraphElement, DrawerDescriptionProps>(
  ({ className, ...props }, ref) => {
    const { descriptionId, registerDescription } = useDrawerContext("DrawerDescription");
    useEffect(() => {
      registerDescription(true);
      return () => registerDescription(false);
    }, [registerDescription]);
    return (
      <p
        ref={ref}
        id={descriptionId}
        data-slot="drawer-description"
        className={cn("mt-2 text-sm text-[var(--ui-muted-foreground)]", className)}
        {...props}
      />
    );
  },
);
DrawerDescription.displayName = "DrawerDescription";

export interface DrawerFooterProps extends HTMLAttributes<HTMLDivElement> {}

export const DrawerFooter = forwardRef<HTMLDivElement, DrawerFooterProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="drawer-footer"
      className={cn(
        "sticky bottom-0 z-10 -mx-5 -mb-5 mt-auto grid flex-none gap-3 border-t border-[var(--ui-border)] bg-[var(--ui-popover)] px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
        className,
      )}
      {...props}
    />
  ),
);
DrawerFooter.displayName = "DrawerFooter";

export interface DrawerCloseProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const DrawerClose = forwardRef<HTMLButtonElement, DrawerCloseProps>(
  ({ className, onClick, type = "button", disabled, children, ...props }, ref) => {
    const { setOpen } = useDrawerContext("DrawerClose");
    return (
      <button
        ref={ref}
        type={type}
        data-slot="drawer-close"
        disabled={disabled}
        className={cn(
          "inline-flex min-h-9 items-center justify-center gap-2 rounded-[var(--ui-radius-button)] text-sm font-medium ui-focus-ring disabled:pointer-events-none disabled:opacity-50",
          className,
        )}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(false);
        }}
        {...props}
      >
        {children}
      </button>
    );
  },
);
DrawerClose.displayName = "DrawerClose";

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}
