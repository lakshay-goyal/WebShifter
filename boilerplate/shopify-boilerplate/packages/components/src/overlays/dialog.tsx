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

export const dialogVariants = cva(
  "relative max-h-[calc(100dvh_-_2rem)] w-full overflow-y-auto overflow-x-hidden rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-popover)] text-[var(--ui-popover-foreground)] shadow-[var(--ui-shadow-lg)]",
  {
    variants: {
      variant: {
        standard: "p-6",
        compact: "p-5",
        wide: "p-6",
        media: "p-0",
        confirm: "p-5",
      },
      size: {
        sm: "text-sm",
        md: "text-sm",
        lg: "text-sm",
      },
    },
    defaultVariants: { variant: "standard", size: "md" },
  },
);

const dialogWidths = {
  sm: "w-[min(26rem,calc(100vw_-_2rem))]",
  md: "w-[min(34rem,calc(100vw_-_2rem))]",
  lg: "w-[min(46rem,calc(100vw_-_2rem))]",
} as const;

export type DialogVariant = NonNullable<VariantProps<typeof dialogVariants>["variant"]>;
export type DialogSize = NonNullable<VariantProps<typeof dialogVariants>["size"]>;

interface DialogContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  titleId: string;
  descriptionId: string;
  hasDescription: boolean;
  registerDescription: (present: boolean) => void;
  variant: DialogVariant;
  size: DialogSize | undefined;
}

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialogContext(component: string): DialogContextValue {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error(`<${component}> must be rendered inside <Dialog>.`);
  }
  return context;
}

export interface DialogProps {
  variant?: DialogVariant;
  size?: DialogSize;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  titleId?: string;
  descriptionId?: string;
  children?: ReactNode;
}

/**
 * Root of the compound dialog. It owns controlled/uncontrolled open state and
 * the ids that tie the surface to its title and description.
 */
export function Dialog({
  variant = "standard",
  size,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  titleId,
  descriptionId,
  children,
}: DialogProps) {
  const generatedId = useId();
  const [hasDescription, registerDescription] = useState(false);
  const [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen,
    onChange: onOpenChange,
  });

  return (
    <DialogContext.Provider
      value={{
        open,
        setOpen,
        titleId: titleId ?? `${generatedId}-title`,
        descriptionId: descriptionId ?? `${generatedId}-description`,
        hasDescription,
        registerDescription,
        variant,
        size,
      }}
    >
      {children}
    </DialogContext.Provider>
  );
}
Dialog.displayName = "Dialog";

export interface DialogTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const DialogTrigger = forwardRef<HTMLButtonElement, DialogTriggerProps>(
  ({ className, onClick, type = "button", disabled, children, ...props }, ref) => {
    const { open, setOpen } = useDialogContext("DialogTrigger");
    return (
      <button
        ref={ref}
        type={type}
        data-slot="dialog-trigger"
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
DialogTrigger.displayName = "DialogTrigger";

export interface DialogContentProps
  extends Omit<DialogHTMLAttributes<HTMLDialogElement>, "open" | "children"> {
  variant?: DialogVariant;
  size?: DialogSize;
  children?: ReactNode;
  /** Render a labelled icon close control in the top corner. */
  showClose?: boolean;
  closeLabel?: string;
}

export const DialogContent = forwardRef<HTMLDialogElement, DialogContentProps>(
  (
    {
      variant: variantProp,
      size: sizeProp,
      className,
      children,
      showClose = true,
      closeLabel = "Close dialog",
      onCancel,
      onClose,
      onClick,
      ...props
    },
    ref,
  ) => {
    const context = useDialogContext("DialogContent");
    const variant = variantProp ?? context.variant;
    const explicitSize = sizeProp ?? context.size;
    const size = explicitSize ?? defaultSizeForVariant(variant);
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

    return (
      <dialog
        ref={setRefs}
        data-slot="dialog"
        data-variant={variant}
        data-size={size}
        data-state={context.open ? "open" : "closed"}
        aria-labelledby={context.titleId}
        aria-describedby={context.hasDescription ? context.descriptionId : undefined}
        className={cn("ui-dialog m-auto bg-transparent p-0", dialogWidths[size], className)}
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
          data-slot="dialog-panel"
          data-variant={variant}
          data-size={size}
          className={dialogVariants({ variant, size })}
        >
          {children}
          {showClose ? (
            <DialogClose
              aria-label={closeLabel}
              className="absolute end-4 top-4 inline-flex size-9 items-center justify-center rounded-[var(--ui-radius-button)] text-[var(--ui-muted-foreground)] transition-colors hover:bg-[var(--ui-muted)] hover:text-[var(--ui-card-foreground)]"
            >
              <X className="size-4" />
            </DialogClose>
          ) : null}
        </div>
      </dialog>
    );
  },
);
DialogContent.displayName = "DialogContent";

export interface DialogHeaderProps extends HTMLAttributes<HTMLDivElement> {}

export const DialogHeader = forwardRef<HTMLDivElement, DialogHeaderProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="dialog-header"
      className={cn("flex items-start justify-between gap-4 pe-8", className)}
      {...props}
    />
  ),
);
DialogHeader.displayName = "DialogHeader";

export interface DialogTitleProps extends Omit<HTMLAttributes<HTMLHeadingElement>, "id"> {}

export const DialogTitle = forwardRef<HTMLHeadingElement, DialogTitleProps>(
  ({ className, ...props }, ref) => {
    const { titleId } = useDialogContext("DialogTitle");
    return (
      <h2
        ref={ref}
        id={titleId}
        data-slot="dialog-title"
        className={cn(
          "m-0 text-lg font-semibold leading-tight text-[var(--ui-card-foreground)]",
          className,
        )}
        {...props}
      />
    );
  },
);
DialogTitle.displayName = "DialogTitle";

export interface DialogDescriptionProps
  extends Omit<HTMLAttributes<HTMLParagraphElement>, "id"> {}

export const DialogDescription = forwardRef<HTMLParagraphElement, DialogDescriptionProps>(
  ({ className, ...props }, ref) => {
    const { descriptionId, registerDescription } = useDialogContext("DialogDescription");
    useEffect(() => {
      registerDescription(true);
      return () => registerDescription(false);
    }, [registerDescription]);
    return (
      <p
        ref={ref}
        id={descriptionId}
        data-slot="dialog-description"
        className={cn("mt-2 text-sm text-[var(--ui-muted-foreground)]", className)}
        {...props}
      />
    );
  },
);
DialogDescription.displayName = "DialogDescription";

export interface DialogFooterProps extends HTMLAttributes<HTMLDivElement> {}

export const DialogFooter = forwardRef<HTMLDivElement, DialogFooterProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="dialog-footer"
      className={cn("mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  ),
);
DialogFooter.displayName = "DialogFooter";

export interface DialogCloseProps extends ButtonHTMLAttributes<HTMLButtonElement> {}

export const DialogClose = forwardRef<HTMLButtonElement, DialogCloseProps>(
  ({ className, onClick, type = "button", disabled, children, ...props }, ref) => {
    const { setOpen } = useDialogContext("DialogClose");
    return (
      <button
        ref={ref}
        type={type}
        data-slot="dialog-close"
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
DialogClose.displayName = "DialogClose";

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

function defaultSizeForVariant(variant: DialogVariant): DialogSize {
  if (variant === "compact" || variant === "confirm") return "sm";
  if (variant === "wide" || variant === "media") return "lg";
  return "md";
}
