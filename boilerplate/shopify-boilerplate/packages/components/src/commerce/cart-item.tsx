import { cva } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { Package, Trash } from "../icons";
import { IconButton } from "../actions/icon-button";
import { QuantitySelector } from "./quantity-selector";

export type CartItemVariant = "row" | "compact" | "panel" | "mini";
export type CartItemState =
  | "default"
  | "updating"
  | "failed"
  | "unavailable"
  | "removed";

export interface CartItemImage {
  src: string;
  alt?: string;
  srcSet?: string;
}

export interface CartItemOption {
  label: string;
  value: string;
}

const cartItemVariants = cva(
  "relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] gap-4 [overflow-wrap:anywhere] text-[var(--ui-foreground)]",
  {
    variants: {
      variant: {
        row: "items-start border-b border-[var(--ui-border)] py-4",
        compact: "items-start py-3",
        panel:
          "items-start rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4 shadow-[var(--ui-shadow-sm)]",
        mini: "items-center gap-3 py-2",
      },
      state: {
        default: "",
        updating: "opacity-80 [aria-busy=true]:cursor-progress",
        failed: "bg-[var(--ui-danger-subtle)]",
        unavailable: "",
        removed: "opacity-60",
      },
    },
    defaultVariants: { variant: "row", state: "default" },
  },
);

const mediaVariants = cva(
  "flex shrink-0 items-center justify-center overflow-hidden rounded-[var(--ui-radius-button)] bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]",
  {
    variants: {
      variant: {
        row: "h-24 w-24",
        compact: "h-14 w-14",
        panel: "h-20 w-20",
        mini: "h-14 w-14",
      },
    },
    defaultVariants: { variant: "row" },
  },
);

function isOptionList(
  options: ReactNode | CartItemOption[],
): options is CartItemOption[] {
  return (
    Array.isArray(options) &&
    options.length > 0 &&
    options.every(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        "label" in entry &&
        "value" in entry,
    )
  );
}

export interface CartItemProps
  extends Omit<HTMLAttributes<HTMLLIElement>, "onChange" | "title"> {
  variant?: CartItemVariant;
  state?: CartItemState;
  /** Stable platform cart-line identifier. */
  lineKey?: string;
  quantity?: number;
  savedForLater?: boolean;
  min?: number;
  max?: number;
  step?: number;
  image?: CartItemImage;
  title: string;
  href?: string;
  /** Free-form node or structured option pairs rendered as a definition list. */
  options?: ReactNode | CartItemOption[];
  /** Server-confirmed unit amount. Compose with `Price`. */
  price?: ReactNode;
  /** Server-confirmed line total. Compose with `Price`. */
  lineTotal?: ReactNode;
  actions?: ReactNode;
  /** Replaces the built-in quantity control. */
  quantitySlot?: ReactNode;
  onQuantityChange?: (value: number) => void;
  onRemove?: () => void;
  removeLabel?: string;
  onSaveForLater?: () => void;
  saveLabel?: string;
  errorMessage?: ReactNode;
  note?: ReactNode;
  delivery?: ReactNode;
}

export const CartItem = forwardRef<HTMLLIElement, CartItemProps>(
  (
    {
      className,
      variant = "row",
      state = "default",
      lineKey,
      quantity = 1,
      savedForLater = false,
      min = 1,
      max = 10,
      step = 1,
      image,
      title,
      href,
      options,
      price,
      lineTotal,
      actions,
      quantitySlot,
      onQuantityChange,
      onRemove,
      removeLabel,
      onSaveForLater,
      saveLabel = "Save for later",
      errorMessage,
      note,
      delivery,
      ...props
    },
    ref,
  ) => {
    const isUnavailable = state === "unavailable";
    const isUpdating = state === "updating";
    const isRemoved = state === "removed";
    const quantityDisabled = isUnavailable || isUpdating || !onQuantityChange;
    const titleClassName = cn(
      "font-semibold leading-snug [overflow-wrap:anywhere] ui-focus-ring",
      (isRemoved || isUnavailable) && "line-through",
    );

    const quantityControl = quantitySlot ?? (
      <QuantitySelector
        variant="inline"
        size="sm"
        value={quantity}
        min={min}
        max={max}
        step={step}
        label={`Quantity for ${title}`}
        disabled={quantityDisabled}
        onValueChange={onQuantityChange}
      />
    );

    return (
      <li
        ref={ref}
        data-slot="cart-item"
        data-variant={variant}
        data-state={state}
        data-line-key={lineKey}
        aria-busy={isUpdating || undefined}
        className={cn(cartItemVariants({ variant, state }), className)}
        {...props}
      >
        <div data-slot="cart-item-media" className={mediaVariants({ variant })}>
          {image ? (
            <img
              src={image.src}
              srcSet={image.srcSet}
              alt=""
              loading="lazy"
              decoding="async"
              className={cn(
                "h-full w-full object-cover",
                (isUnavailable || isUpdating || isRemoved) && "opacity-60",
              )}
            />
          ) : (
            <Package className="h-6 w-6" aria-hidden="true" />
          )}
        </div>

        <div data-slot="cart-item-details" className="flex min-w-0 flex-col gap-1">
          {href ? (
            <a
              data-slot="cart-item-title"
              href={href}
              className={cn(titleClassName, "text-[var(--ui-foreground)]")}
            >
              {title}
            </a>
          ) : (
            <span
              data-slot="cart-item-title"
              className={cn(titleClassName, "text-[var(--ui-foreground)]")}
            >
              {title}
            </span>
          )}

          {isOptionList(options) ? (
            <dl data-slot="cart-item-options" className="m-0 flex flex-wrap gap-x-2 text-xs text-[var(--ui-muted-foreground)]">
              {options.map((option) => (
                <div key={`${option.label}-${option.value}`} className="inline-flex gap-1">
                  <dt className="sr-only">{option.label}</dt>
                  <dd className="m-0">
                    {option.label}: {option.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : options && !Array.isArray(options) ? (
            <div data-slot="cart-item-options" className="text-xs text-[var(--ui-muted-foreground)]">
              {options}
            </div>
          ) : null}

          {delivery ? (
            <div data-slot="cart-item-delivery" className="text-xs text-[var(--ui-muted-foreground)]">
              {delivery}
            </div>
          ) : null}

          {variant === "mini" ? (
            <div
              data-slot="cart-item-quantity-price"
              className="text-xs text-[var(--ui-muted-foreground)]"
            >
              Qty {quantity}
              {price ? <> × {price}</> : null}
            </div>
          ) : null}

          {savedForLater ? (
            <span data-slot="cart-item-saved" className="text-xs font-medium text-[var(--ui-muted-foreground)]">
              Saved for later
            </span>
          ) : null}

          {isUnavailable ? (
            <p data-slot="cart-item-note" className="m-0 text-xs font-medium text-[var(--ui-danger)]">
              {note ?? "No longer available — remove it to continue."}
            </p>
          ) : note ? (
            <p data-slot="cart-item-note" className="m-0 text-xs text-[var(--ui-muted-foreground)]">
              {note}
            </p>
          ) : null}

          {state === "failed" ? (
            <p data-slot="cart-item-error" role="alert" className="m-0 text-xs font-medium text-[var(--ui-danger)]">
              {errorMessage ?? "We couldn't update this line."}
            </p>
          ) : null}

          {isRemoved ? (
            <span role="status" className="sr-only">
              Removed from cart
            </span>
          ) : null}
        </div>

        <div data-slot="cart-item-actions" className="flex flex-col items-end gap-2">
          {variant !== "mini" && price ? (
            <div data-slot="cart-item-price" className="text-sm text-[var(--ui-muted-foreground)]">
              {price}
            </div>
          ) : null}
          {lineTotal ? (
            <div data-slot="cart-item-line-total" className="text-sm font-semibold">
              {lineTotal}
            </div>
          ) : null}
          {quantityControl}
          {onSaveForLater ? (
            <button
              type="button"
              data-slot="cart-item-save"
              disabled={isUpdating}
              className="text-xs font-medium text-[var(--ui-primary)] underline-offset-2 hover:underline disabled:pointer-events-none disabled:opacity-50 ui-focus-ring"
              onClick={onSaveForLater}
            >
              {savedForLater ? "Move to cart" : saveLabel}
            </button>
          ) : null}
          {onRemove ? (
            <IconButton
              variant="quiet"
              size="sm"
              label={`${removeLabel ?? "Remove"} ${title}`}
              disabled={isUpdating}
              onClick={onRemove}
            >
              <Trash className="h-4 w-4" />
            </IconButton>
          ) : null}
          {actions}
        </div>
      </li>
    );
  },
);
CartItem.displayName = "CartItem";

export { cartItemVariants, mediaVariants as cartItemMediaVariants };
