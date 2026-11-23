import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type FormEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";
import { AlertTriangle, Clock, Info, MapPin, Truck } from "../icons";

export type DeliveryPromiseVariant =
  | "panel"
  | "soft"
  | "inline"
  | "compact"
  | "pincode";
export type DeliveryPromiseState =
  | "default"
  | "unknown"
  | "free-shipping"
  | "made-to-order"
  | "unavailable";

export interface DeliveryPromiseRow {
  icon?: ReactNode;
  label: ReactNode;
  value: ReactNode;
  action?: ReactNode;
}

const deliveryVariants = cva(
  "flex min-w-0 flex-col gap-3 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        panel:
          "rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4",
        soft: "rounded-[var(--ui-radius-card)] bg-[var(--ui-muted)] p-4",
        inline: "flex-row items-start gap-2",
        compact: "flex-row items-center gap-2 text-xs",
        pincode:
          "rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4",
      },
      state: {
        default: "",
        unknown: "border-dashed border-[var(--ui-border-strong)]",
        "free-shipping": "",
        "made-to-order": "",
        unavailable: "border-[var(--ui-danger)]",
      },
    },
    defaultVariants: { variant: "panel", state: "default" },
  },
);

const iconVariants = cva("inline-flex shrink-0 items-center justify-center", {
  variants: {
    state: {
      default: "text-[var(--ui-primary)]",
      unknown: "text-[var(--ui-muted-foreground)]",
      "free-shipping": "text-[var(--ui-success)]",
      "made-to-order": "text-[var(--ui-warning)]",
      unavailable: "text-[var(--ui-danger)]",
    },
  },
  defaultVariants: { state: "default" },
});

const valueVariants = cva("min-w-0 flex-1", {
  variants: {
    state: {
      default: "text-[var(--ui-foreground)]",
      unknown: "text-[var(--ui-muted-foreground)]",
      "free-shipping": "text-[var(--ui-success)]",
      "made-to-order": "text-[var(--ui-warning)]",
      unavailable: "text-[var(--ui-danger)]",
    },
  },
  defaultVariants: { state: "default" },
});

export interface DeliveryPromiseProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "title"> {
  variant?: DeliveryPromiseVariant;
  state?: DeliveryPromiseState;
  pending?: boolean;
  /** The main honest sentence, e.g. "Free delivery over USD 50". */
  copy?: ReactNode;
  icon?: ReactNode;
  title?: ReactNode;
  /** Secondary caveat under the main sentence. */
  detail?: ReactNode;
  /** Structured facts rendered as a list instead of the single default row. */
  rows?: DeliveryPromiseRow[];
  note?: ReactNode;
  action?: ReactNode;
  pincode?: string;
  defaultPincode?: string;
  onChangePincode?: (value: string) => void;
  onPincodeSubmit?: (pincode: string) => void;
  pincodeLabel?: string;
  pincodePlaceholder?: string;
  submitLabel?: string;
  /** Result line announced through a polite status region. */
  result?: ReactNode;
  pendingLabel?: string;
}

export const DeliveryPromise = forwardRef<HTMLDivElement, DeliveryPromiseProps>(
  (
    {
      className,
      variant = "panel",
      state = "default",
      pending = false,
      copy,
      icon,
      title,
      detail,
      rows,
      note,
      action,
      pincode,
      defaultPincode,
      onChangePincode,
      onPincodeSubmit,
      pincodeLabel = "PIN code",
      pincodePlaceholder = "Enter a PIN code",
      submitLabel = "Check",
      result,
      pendingLabel = "Checking delivery options…",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = `${generatedId}-pincode`;
    const [pincodeValue, setPincodeValue] = useControllableState<string>({
      prop: pincode,
      defaultProp: defaultPincode ?? "",
      onChange: onChangePincode,
    });

    const DefaultIcon =
      state === "free-shipping"
        ? Truck
        : state === "made-to-order"
          ? Clock
          : state === "unavailable"
            ? AlertTriangle
            : state === "unknown"
              ? Info
              : variant === "pincode"
                ? MapPin
                : Truck;

    const mainCopy =
      copy ??
      (state === "unknown"
        ? "Delivery options depend on your location."
        : undefined);

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      onPincodeSubmit?.(pincodeValue);
    };

    const defaultRow = (
      <div
        data-slot="delivery-promise-row"
        className={cn(
          "flex min-w-0 items-start gap-2",
          variant === "compact" && "flex-wrap items-center",
        )}
      >
        <span
          data-slot="delivery-promise-icon"
          aria-hidden="true"
          className={cn(iconVariants({ state }), variant === "compact" ? "[&>svg]:h-4 [&>svg]:w-4" : "[&>svg]:h-5 [&>svg]:w-5")}
        >
          {icon ?? <DefaultIcon />}
        </span>
        <span className={valueVariants({ state })}>
          {title && variant !== "compact" ? (
            <span className="block text-sm font-semibold">{title}</span>
          ) : null}
          {mainCopy ? (
            <span data-slot="delivery-promise-value" className="block">
              {mainCopy}
            </span>
          ) : null}
          {detail ? (
            <span
              data-slot="delivery-promise-detail"
              className="block text-xs text-[var(--ui-muted-foreground)]"
            >
              {detail}
            </span>
          ) : null}
        </span>
        {action ? (
          <span data-slot="delivery-promise-action" className="shrink-0">
            {action}
          </span>
        ) : null}
      </div>
    );

    return (
      <div
        ref={ref}
        data-slot="delivery-promise"
        data-variant={variant}
        data-state={state}
        data-pending={pending ? "true" : undefined}
        aria-busy={pending || undefined}
        className={cn(deliveryVariants({ variant, state }), className)}
        {...props}
      >
        {title && variant !== "compact" ? (
          <p data-slot="delivery-promise-title" className="m-0 text-base font-semibold">
            {title}
          </p>
        ) : null}

        {rows && rows.length > 0 ? (
          <ul
            data-slot="delivery-promise-list"
            className="m-0 flex list-none flex-col gap-2 p-0"
          >
            {rows.map((row, index) => (
              <li
                key={index}
                data-slot="delivery-promise-row"
                className="flex min-w-0 flex-wrap items-start gap-2"
              >
                <span
                  data-slot="delivery-promise-icon"
                  aria-hidden="true"
                  className={cn(iconVariants({ state }), "[&>svg]:h-5 [&>svg]:w-5")}
                >
                  {row.icon ?? <DefaultIcon />}
                </span>
                <span className={valueVariants({ state })}>
                  <span data-slot="delivery-promise-label" className="block text-sm font-semibold">
                    {row.label}
                  </span>
                  <span data-slot="delivery-promise-value" className="block">
                    {row.value}
                  </span>
                </span>
                {row.action ? (
                  <span data-slot="delivery-promise-action" className="shrink-0">
                    {row.action}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          defaultRow
        )}

        {variant === "pincode" ? (
          <form
            data-slot="delivery-promise-form"
            className="flex flex-wrap items-end gap-2"
            onSubmit={handleSubmit}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <label htmlFor={inputId} className="text-xs font-medium text-[var(--ui-foreground)]">
                {pincodeLabel}
              </label>
              <input
                id={inputId}
                data-slot="delivery-promise-input"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder={pincodePlaceholder}
                value={pincodeValue}
                disabled={pending}
                className="ui-native-input h-[var(--ui-control-height-md)] min-w-0 rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-background)] px-3 text-base text-[var(--ui-foreground)] ui-focus-ring"
                onChange={(event) => setPincodeValue(event.target.value)}
              />
            </div>
            <button
              type="submit"
              data-slot="delivery-promise-submit"
              disabled={pending}
              className="inline-flex h-[var(--ui-control-height-md)] items-center justify-center rounded-[var(--ui-radius-button)] bg-[var(--ui-primary)] px-4 text-sm font-medium text-[var(--ui-primary-foreground)] transition-colors hover:bg-[var(--ui-primary-hover)] disabled:pointer-events-none disabled:opacity-50 ui-focus-ring"
            >
              {submitLabel}
            </button>
          </form>
        ) : null}

        {variant === "pincode" ? (
          <p
            data-slot="delivery-promise-result"
            role="status"
            aria-live="polite"
            className={cn(
              "m-0 text-xs",
              state === "unavailable" ? "text-[var(--ui-danger)]" : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {pending ? pendingLabel : result}
          </p>
        ) : null}

        {note ? (
          <p
            data-slot="delivery-promise-note"
            className="m-0 text-xs text-[var(--ui-muted-foreground)]"
          >
            {note}
          </p>
        ) : null}
      </div>
    );
  },
);
DeliveryPromise.displayName = "DeliveryPromise";

export { deliveryVariants as deliveryPromiseVariants };
