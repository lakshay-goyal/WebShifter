import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type FormEventHandler,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Button } from "../actions";
import { Badge } from "../content";
import { Alert } from "../feedback";
import {
  Price,
  QuantitySelector,
  Rating,
  VariantPicker,
  type VariantOption,
  type VariantPickerVariant,
} from "../commerce";
import { cn } from "../lib/cn";

export type PurchasePanelVariant = "standard" | "sticky" | "compact";
export type PurchaseAvailability = "in-stock" | "low-stock" | "out-of-stock" | "preorder";

export interface PurchaseAvailabilityInfo {
  state: PurchaseAvailability;
  /** Merchant-supplied wording. Neutral defaults are used when omitted. */
  label?: ReactNode;
}

export interface PurchasePanelVariantGroup {
  /** Real form field name submitted with the purchase. */
  name: string;
  label: string;
  options: VariantOption[];
  variant?: VariantPickerVariant;
  selected?: string | string[];
  defaultSelected?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  multiple?: boolean;
  note?: ReactNode;
}

export interface PurchasePanelRating {
  value: number;
  count?: number;
  max?: number;
  label?: string;
}

export interface PurchasePanelProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "onSubmit"> {
  variant?: PurchasePanelVariant;
  title: ReactNode;
  /** Heading level for the product title. Defaults to `h2`. */
  titleAs?: "h1" | "h2" | "h3";
  vendor?: ReactNode;
  /** Payable amount in the major currency unit. */
  price: number;
  currency?: string;
  locale?: string | string[];
  /** Localised amount override supplied by the platform adapter. */
  formattedPrice?: string;
  compareAtPrice?: number;
  compareAtFormatted?: string;
  discountLabel?: string;
  priceNote?: ReactNode;
  rating?: PurchasePanelRating | null;
  availability: PurchaseAvailabilityInfo | PurchaseAvailability;
  /** One entry per product option, rendered with `VariantPicker`. */
  variants?: PurchasePanelVariantGroup[];
  quantity?: number;
  defaultQuantity?: number;
  minQuantity?: number;
  maxQuantity?: number;
  quantityLabel?: string;
  quantityName?: string;
  onQuantityChange?: (value: number) => void;
  /** Full control over the primary action. It is disabled while sold out. */
  primaryAction?: ReactNode;
  submitLabel?: ReactNode;
  secondaryAction?: ReactNode;
  /** Delivery estimate slot. Use `DeliveryPromise` for real estimates. */
  delivery?: ReactNode;
  description?: ReactNode;
  note?: ReactNode;
  pending?: boolean;
  error?: ReactNode;
  onSubmit?: FormEventHandler<HTMLFormElement>;
}

const panelVariants = cva(
  "flex min-w-0 flex-col gap-6 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        standard: "",
        sticky: "self-start lg:sticky lg:top-6",
        compact: "gap-4",
      },
    },
    defaultVariants: { variant: "standard" },
  },
);

const availabilityTone: Record<
  PurchaseAvailability,
  "success" | "warning" | "danger" | "info"
> = {
  "in-stock": "success",
  "low-stock": "warning",
  "out-of-stock": "danger",
  preorder: "info",
};

const availabilityLabel: Record<PurchaseAvailability, string> = {
  "in-stock": "In stock",
  "low-stock": "Low stock",
  "out-of-stock": "Out of stock",
  preorder: "Pre-order",
};

function resolveAvailability(
  availability: PurchaseAvailabilityInfo | PurchaseAvailability,
): PurchaseAvailabilityInfo {
  return typeof availability === "string" ? { state: availability } : availability;
}

export const PurchasePanel = forwardRef<HTMLDivElement, PurchasePanelProps>(
  (
    {
      className,
      variant = "standard",
      title,
      titleAs = "h2",
      vendor,
      price,
      currency,
      locale,
      formattedPrice,
      compareAtPrice,
      compareAtFormatted,
      discountLabel,
      priceNote,
      rating,
      availability,
      variants,
      quantity,
      defaultQuantity,
      minQuantity = 1,
      maxQuantity = 10,
      quantityLabel = "Quantity",
      quantityName = "quantity",
      onQuantityChange,
      primaryAction,
      submitLabel,
      secondaryAction,
      delivery,
      description,
      note,
      pending = false,
      error,
      onSubmit,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = `${generatedId}-title`;
    const availabilityId = `${generatedId}-availability`;
    const info = resolveAvailability(availability);
    const soldOut = info.state === "out-of-stock";
    const Heading = titleAs;

    const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
      if (soldOut) {
        event.preventDefault();
        return;
      }
      if (onSubmit) {
        onSubmit(event);
        return;
      }
      // Without a caller-owned handler the form must not navigate or claim a
      // cart mutation. Native validation has already run at this point.
      event.preventDefault();
    };

    return (
      <div
        ref={ref}
        data-slot="purchase-panel"
        data-variant={variant}
        data-availability={info.state}
        data-pending={pending ? "true" : undefined}
        className={cn(panelVariants({ variant }), className)}
        {...props}
      >
        <form
          data-slot="purchase-panel-form"
          aria-labelledby={headingId}
          aria-busy={pending || undefined}
          className="flex min-w-0 flex-col gap-5"
          onSubmit={handleSubmit}
        >
          <div data-slot="purchase-panel-header" className="flex min-w-0 flex-col gap-2">
            {vendor ? (
              <p
                data-slot="purchase-panel-vendor"
                className="m-0 text-sm text-[var(--ui-muted-foreground)]"
              >
                {vendor}
              </p>
            ) : null}

            <Heading
              id={headingId}
              data-slot="purchase-panel-title"
              className="m-0 text-2xl font-semibold leading-tight text-[var(--ui-foreground)]"
            >
              {title}
            </Heading>

            {rating ? (
              <Rating
                data-slot="purchase-panel-rating"
                variant="compact"
                value={rating.value}
                count={rating.count}
                max={rating.max}
                label={rating.label}
              />
            ) : null}

            <div
              data-slot="purchase-panel-price-row"
              className="flex flex-wrap items-center gap-x-3 gap-y-2"
            >
              <Price
                data-slot="purchase-panel-price"
                amount={price}
                currency={currency}
                locale={locale}
                formatted={formattedPrice}
                compareAt={compareAtPrice}
                compareAtFormatted={compareAtFormatted}
                discountLabel={discountLabel}
                note={priceNote}
                variant={variant === "compact" ? "compact" : "standard"}
                state={soldOut ? "unavailable" : "default"}
              />
              <span id={availabilityId} data-slot="purchase-panel-availability">
                <Badge
                  variant="soft"
                  tone={availabilityTone[info.state]}
                  size="sm"
                  dot
                >
                  {info.label ?? availabilityLabel[info.state]}
                </Badge>
              </span>
            </div>
          </div>

          {variants && variants.length > 0 ? (
            <div
              data-slot="purchase-panel-variants"
              className="flex min-w-0 flex-col gap-4"
            >
              {variants.map((group) => (
                <VariantPicker
                  key={group.name}
                  name={group.name}
                  label={group.label}
                  options={group.options}
                  variant={group.variant}
                  selected={group.selected}
                  defaultSelected={group.defaultSelected}
                  onValueChange={group.onValueChange}
                  multiple={group.multiple}
                  note={group.note}
                />
              ))}
            </div>
          ) : null}

          <QuantitySelector
            data-slot="purchase-panel-quantity"
            size="lg"
            name={quantityName}
            label={quantityLabel}
            value={quantity}
            defaultValue={defaultQuantity}
            min={minQuantity}
            max={maxQuantity}
            disabled={pending || soldOut}
            onValueChange={onQuantityChange}
          />

          {error ? (
            <Alert
              data-slot="purchase-panel-error"
              variant="soft"
              tone="danger"
              description={error}
            />
          ) : null}

          <fieldset
            data-slot="purchase-panel-purchase"
            disabled={soldOut}
            className="m-0 min-w-0 border-0 p-0"
          >
            {primaryAction ?? (
              <Button
                type="submit"
                size="lg"
                block
                loading={pending}
                disabled={soldOut}
                aria-describedby={availabilityId}
              >
                {submitLabel ?? "Add to cart"}
              </Button>
            )}
          </fieldset>

          {secondaryAction ? (
            <div data-slot="purchase-panel-secondary" className="min-w-0">
              {secondaryAction}
            </div>
          ) : null}

          {note ? (
            <p
              data-slot="purchase-panel-note"
              className="m-0 text-xs text-[var(--ui-muted-foreground)]"
            >
              {note}
            </p>
          ) : null}
        </form>

        {delivery ? (
          <div data-slot="purchase-panel-delivery" className="min-w-0">
            {delivery}
          </div>
        ) : null}

        {description ? (
          <div
            data-slot="purchase-panel-description"
            className="min-w-0 text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
          >
            {description}
          </div>
        ) : null}
      </div>
    );
  },
);

PurchasePanel.displayName = "PurchasePanel";
