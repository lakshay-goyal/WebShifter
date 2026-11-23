import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { X } from "../icons";
import { cn } from "../lib/cn";

const toastVariants = cva(
  "pointer-events-auto relative flex w-full max-w-md items-start gap-3 rounded-[var(--ui-radius-md)] border p-4 text-[var(--ui-font-size-sm)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        surface:
          "border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-card-foreground)] shadow-[var(--ui-shadow-lg)]",
        success:
          "border-[var(--ui-success)] bg-[var(--ui-success-subtle)] text-[var(--ui-foreground)] shadow-[var(--ui-shadow-lg)]",
        outline:
          "border-2 border-[var(--ui-border-strong)] bg-[var(--ui-card)] text-[var(--ui-card-foreground)]",
        cart:
          "border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-card-foreground)] shadow-[var(--ui-shadow-lg)]",
        promo:
          "border-[var(--ui-sale)] bg-[var(--ui-sale-subtle)] text-[var(--ui-foreground)] shadow-[var(--ui-shadow-lg)]",
      },
      tone: {
        neutral: "",
        info: "",
        success: "",
        warning: "",
        danger: "",
        sale: "",
      },
    },
    compoundVariants: [
      { variant: "outline", tone: "neutral", class: "border-[var(--ui-border-strong)]" },
      { variant: "outline", tone: "info", class: "border-[var(--ui-info)]" },
      { variant: "outline", tone: "success", class: "border-[var(--ui-success)]" },
      { variant: "outline", tone: "warning", class: "border-[var(--ui-warning)]" },
      { variant: "outline", tone: "danger", class: "border-[var(--ui-danger)]" },
      { variant: "outline", tone: "sale", class: "border-[var(--ui-sale)]" },
      { variant: "surface", tone: "info", class: "border-[var(--ui-info)]" },
      { variant: "surface", tone: "success", class: "border-[var(--ui-success)]" },
      { variant: "surface", tone: "warning", class: "border-[var(--ui-warning)]" },
      { variant: "surface", tone: "danger", class: "border-[var(--ui-danger)]" },
      { variant: "surface", tone: "sale", class: "border-[var(--ui-sale)]" },
    ],
    defaultVariants: { variant: "surface", tone: "neutral" },
  },
);

const toastAccentVariants = cva("", {
  variants: {
    tone: {
      neutral: "text-[var(--ui-muted-foreground)]",
      info: "text-[var(--ui-info)]",
      success: "text-[var(--ui-success)]",
      warning: "text-[var(--ui-warning)]",
      danger: "text-[var(--ui-danger)]",
      sale: "text-[var(--ui-sale)]",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type ToastVariant = NonNullable<VariantProps<typeof toastVariants>["variant"]>;
export type ToastTone = NonNullable<VariantProps<typeof toastVariants>["tone"]>;

export interface ToastProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof toastVariants> {
  /** Safe hidden state for SSR before a trigger runs. */
  hidden?: boolean;
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** Cart thumbnail; decorative because the message repeats the product. */
  media?: ReactNode;
  price?: ReactNode;
  action?: ReactNode;
  dismissLabel?: string;
  onDismiss?: () => void;
}

export const Toast = forwardRef<HTMLDivElement, ToastProps>(
  (
    {
      className,
      variant,
      tone,
      hidden = false,
      title,
      description,
      icon,
      media,
      price,
      action,
      dismissLabel = "Dismiss",
      onDismiss,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedTone =
      tone ?? (variant === "success" ? "success" : variant === "promo" ? "sale" : "neutral");
    const liveRole = resolvedTone === "danger" ? "alert" : "status";

    return (
      <div
        ref={ref}
        data-slot="toast"
        data-variant={variant ?? "surface"}
        data-tone={resolvedTone}
        data-state={hidden ? "hidden" : "visible"}
        hidden={hidden || undefined}
        className={cn(toastVariants({ variant, tone: resolvedTone }), className)}
        {...props}
      >
        {media ? (
          <div
            aria-hidden="true"
            data-slot="toast-media"
            className="mt-0.5 inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-sm)] bg-[var(--ui-muted)] [&_img]:size-full [&_img]:object-cover"
          >
            {media}
          </div>
        ) : null}

        {icon ? (
          <span
            aria-hidden="true"
            data-slot="toast-icon"
            className={cn(
              "mt-0.5 inline-flex shrink-0 items-center [&_svg]:size-5",
              toastAccentVariants({ tone: resolvedTone }),
            )}
          >
            {icon}
          </span>
        ) : null}

        <div
          data-slot="toast-body"
          role={liveRole}
          aria-live={liveRole === "alert" ? "assertive" : "polite"}
          aria-atomic="true"
          className="min-w-0 flex-1 space-y-0.5"
        >
          {title ? (
            <div data-slot="toast-title" className="font-semibold leading-snug">
              {title}
            </div>
          ) : null}
          {description ? (
            <div
              data-slot="toast-description"
              className="leading-relaxed text-[var(--ui-muted-foreground)]"
            >
              {description}
            </div>
          ) : null}
          {price ? (
            <div data-slot="toast-price" className="block pt-0.5 font-medium tabular-nums">
              {price}
            </div>
          ) : null}
          {children}
          {action ? (
            <div data-slot="toast-actions" className="flex flex-wrap items-center gap-2 pt-2">
              {action}
            </div>
          ) : null}
        </div>

        {onDismiss ? (
          <button
            type="button"
            aria-label={dismissLabel}
            data-slot="toast-close"
            onClick={onDismiss}
            className="ui-focus-ring -m-1 inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--ui-radius-sm)] text-current transition-colors hover:bg-[var(--ui-muted)]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
    );
  },
);
Toast.displayName = "Toast";

export interface ToastInput {
  id?: string;
  title?: ReactNode;
  description?: ReactNode;
  variant?: ToastVariant;
  tone?: ToastTone;
  icon?: ReactNode;
  media?: ReactNode;
  price?: ReactNode;
  action?: ReactNode;
  className?: string;
  dismissLabel?: string;
  /** Auto-dismiss delay in milliseconds. Zero keeps the toast until dismissed. */
  duration?: number;
}

export interface ToastItem extends ToastInput {
  id: string;
}

export interface ToastContextValue {
  toasts: ToastItem[];
  toast: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
  duration: number;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export interface ToastProviderProps {
  children: ReactNode;
  /** Default auto-dismiss delay in milliseconds. */
  duration?: number;
  /** Maximum number of stacked toasts kept in state. */
  max?: number;
}

export function ToastProvider({
  children,
  duration = 5000,
  max = 3,
}: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = input.id ?? `ui-toast-${counter.current++}`;
      setToasts((previous) => {
        const next = [...previous.filter((item) => item.id !== id), { ...input, id }];
        return max > 0 ? next.slice(-max) : next;
      });
      return id;
    },
    [max],
  );

  const dismiss = useCallback((id: string) => {
    setToasts((previous) => previous.filter((item) => item.id !== id));
  }, []);

  const dismissAll = useCallback(() => setToasts([]), []);

  const contextValue = useMemo<ToastContextValue>(
    () => ({ toasts, toast, dismiss, dismissAll, duration }),
    [toasts, toast, dismiss, dismissAll, duration],
  );

  return <ToastContext.Provider value={contextValue}>{children}</ToastContext.Provider>;
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside a ToastProvider.");
  }
  return context;
}

interface ToastViewportItemProps {
  item: ToastItem;
  duration: number;
  onDismiss: (id: string) => void;
}

function ToastViewportItem({ item, duration, onDismiss }: ToastViewportItemProps) {
  const [paused, setPaused] = useState(false);
  const delay = item.duration ?? duration;

  useEffect(() => {
    if (paused || !Number.isFinite(delay) || delay <= 0) return;
    const timer = setTimeout(() => onDismiss(item.id), delay);
    return () => clearTimeout(timer);
  }, [delay, item.id, onDismiss, paused]);

  return (
    <div
      data-slot="toast-item"
      className="pointer-events-auto w-full animate-[ui-toast-in_var(--ui-duration)_var(--ui-ease)] motion-reduce:animate-none sm:w-auto"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <Toast
        variant={item.variant}
        tone={item.tone}
        title={item.title}
        description={item.description}
        icon={item.icon}
        media={item.media}
        price={item.price}
        action={item.action}
        className={item.className}
        dismissLabel={item.dismissLabel}
        onDismiss={() => onDismiss(item.id)}
      />
    </div>
  );
}

export interface ToastViewportProps extends HTMLAttributes<HTMLDivElement> {
  /** Accessible name for the notification region. */
  label?: string;
}

export const ToastViewport = forwardRef<HTMLDivElement, ToastViewportProps>(
  ({ className, label = "Notifications", ...props }, ref) => {
    const { toasts, dismiss, duration } = useToast();

    if (toasts.length === 0) return null;

    return (
      <div
        ref={ref}
        data-slot="toast-viewport"
        role="region"
        aria-label={label}
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col-reverse items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end",
          className,
        )}
        {...props}
      >
        {toasts.map((item) => (
          <ToastViewportItem
            key={item.id}
            item={item}
            duration={duration}
            onDismiss={dismiss}
          />
        ))}
      </div>
    );
  },
);
ToastViewport.displayName = "ToastViewport";

export { toastVariants, toastAccentVariants };
