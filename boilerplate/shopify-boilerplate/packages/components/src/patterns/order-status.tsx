import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Badge } from "../content";
import { DeliveryPromise } from "../commerce";
import { Alert } from "../feedback";
import { AlertTriangle, Check } from "../icons";
import { cn } from "../lib/cn";

export type OrderStatusVariant = "timeline" | "panel" | "compact";
export type OrderStatusState =
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "unknown";
export type OrderEventState = "complete" | "current" | "upcoming" | "error";

export interface OrderStatusEvent {
  label: ReactNode;
  description?: ReactNode;
  /** ISO timestamp or another value accepted by `<time dateTime>`. */
  timestamp?: string;
  /** Preformatted timestamp override. */
  timestampLabel?: ReactNode;
  state: OrderEventState;
}

export interface OrderStatusProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: OrderStatusVariant;
  orderNumber: ReactNode;
  orderLabel?: ReactNode;
  status: OrderStatusState;
  statusLabel?: ReactNode;
  heading?: ReactNode;
  headingAs?: "h1" | "h2" | "h3";
  description?: ReactNode;
  events?: OrderStatusEvent[];
  estimatedWindow?: ReactNode;
  estimatedLabel?: ReactNode;
  updatedAt?: string;
  updatedAtLabel?: ReactNode;
  timezone?: string;
  supportAction?: ReactNode;
  cancelAction?: ReactNode;
  actionsLabel?: string;
  unknownMessage?: ReactNode;
}

const statusVariants = cva(
  "min-w-0 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        timeline: "flex flex-col gap-5",
        panel:
          "flex flex-col gap-5 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4 shadow-[var(--ui-shadow-sm)] sm:p-6",
        compact: "flex flex-col gap-4 text-sm",
      },
    },
    defaultVariants: { variant: "timeline" },
  },
);

const statusTone: Record<
  OrderStatusState,
  "success" | "info" | "warning" | "danger"
> = {
  confirmed: "info",
  processing: "info",
  shipped: "info",
  delivered: "success",
  cancelled: "danger",
  unknown: "warning",
};

const defaultStatusLabel: Record<OrderStatusState, string> = {
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  unknown: "Status unavailable",
};

const eventStateLabel: Record<OrderEventState, string> = {
  complete: "Complete",
  current: "Current",
  upcoming: "Upcoming",
  error: "Issue",
};

const eventMarkerVariants = cva(
  "relative z-10 grid size-8 place-items-center rounded-[var(--ui-radius-full)] border",
  {
    variants: {
      state: {
        complete:
          "border-[var(--ui-success)] bg-[var(--ui-success)] text-[var(--ui-success-foreground)]",
        current:
          "border-[var(--ui-primary)] bg-[var(--ui-card)] text-[var(--ui-primary)]",
        upcoming:
          "border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-muted-foreground)]",
        error:
          "border-[var(--ui-danger)] bg-[var(--ui-danger-subtle)] text-[var(--ui-danger)]",
      },
    },
    defaultVariants: { state: "upcoming" },
  },
);

function formatDateTime(value: string, timeZone?: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timeZone ?? "UTC",
    }).format(date);
  } catch {
    return value;
  }
}

export const OrderStatus = forwardRef<HTMLElement, OrderStatusProps>(
  (
    {
      className,
      orderNumber,
      orderLabel = "Order",
      status,
      statusLabel,
      heading,
      headingAs = "h2",
      description,
      events,
      estimatedWindow,
      estimatedLabel,
      updatedAt,
      updatedAtLabel,
      timezone,
      supportAction,
      cancelAction,
      actionsLabel = "Order actions",
      unknownMessage,
      variant = "timeline",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = `${generatedId}-heading`;
    const resolvedStatusLabel =
      statusLabel ?? defaultStatusLabel[status] ?? defaultStatusLabel.unknown;
    const Heading = headingAs;
    const eventList = events ?? [];
    const hasActions = Boolean(supportAction || cancelAction);

    const resolvedEstimate =
      estimatedWindow ??
      (status === "delivered"
        ? "Delivered"
        : status === "cancelled"
          ? "Order cancelled"
          : "Not yet available");
    const estimateKnown =
      estimatedWindow !== undefined ||
      status === "delivered" ||
      status === "cancelled";

    return (
      <section
        ref={ref}
        data-slot="order-status"
        data-variant={variant}
        data-state={status}
        aria-labelledby={headingId}
        className={cn(statusVariants({ variant }), className)}
        {...props}
      >
        <div
          data-slot="order-status-header"
          className="flex min-w-0 flex-wrap items-start justify-between gap-3"
        >
          <p
            data-slot="order-status-number"
            className="m-0 min-w-0 text-sm text-[var(--ui-muted-foreground)]"
          >
            <span>{orderLabel} </span>
            <span className="font-semibold text-[var(--ui-foreground)]">
              {orderNumber}
            </span>
          </p>
          <span role="status" aria-live="polite">
            <Badge variant="soft" tone={statusTone[status]} size="sm" dot>
              {resolvedStatusLabel}
            </Badge>
          </span>
        </div>

        <div data-slot="order-status-heading-group" className="flex min-w-0 flex-col gap-1.5">
          <Heading
            id={headingId}
            data-slot="order-status-heading"
            className="m-0 text-xl font-semibold leading-tight text-[var(--ui-foreground)]"
          >
            {heading ?? resolvedStatusLabel}
          </Heading>
          {description ? (
            <p
              data-slot="order-status-description"
              className="m-0 text-sm text-[var(--ui-muted-foreground)]"
            >
              {description}
            </p>
          ) : null}
        </div>

        {status === "unknown" ? (
          <Alert
            data-slot="order-status-unknown"
            variant="soft"
            tone="warning"
            description={
              unknownMessage ??
              "The latest order status is not available yet."
            }
          />
        ) : null}

        {eventList.length > 0 ? (
          <ol
            data-slot="order-status-events"
            className="m-0 flex min-w-0 list-none flex-col gap-4 p-0"
          >
            {eventList.map((event, index) => (
              <li
                key={index}
                data-slot="order-status-event"
                data-state={event.state}
                aria-current={event.state === "current" ? "step" : undefined}
                className="relative grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] gap-3"
              >
                {index < eventList.length - 1 ? (
                  <span
                    aria-hidden="true"
                    data-slot="order-status-connector"
                    className="absolute start-4 top-9 -bottom-4 w-px bg-[var(--ui-border)]"
                  />
                ) : null}

                <span
                  aria-hidden="true"
                  data-slot="order-status-marker"
                  className={cn(eventMarkerVariants({ state: event.state }))}
                >
                  {event.state === "complete" ? (
                    <Check className="size-4" />
                  ) : event.state === "error" ? (
                    <AlertTriangle className="size-4" />
                  ) : (
                    <span
                      className={cn(
                        "block size-2 rounded-[var(--ui-radius-full)]",
                        event.state === "current"
                          ? "bg-[var(--ui-primary)]"
                          : "border border-[var(--ui-border-strong)]",
                      )}
                    />
                  )}
                </span>

                <div className="min-w-0 pt-1">
                  <p className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm font-medium text-[var(--ui-foreground)]">
                    <span className="min-w-0">{event.label}</span>
                    <span className="sr-only">
                      {" "}
                      — {eventStateLabel[event.state]}
                    </span>
                  </p>
                  {event.description ? (
                    <p className="m-0 mt-1 text-sm text-[var(--ui-muted-foreground)]">
                      {event.description}
                    </p>
                  ) : null}
                  {event.timestamp ? (
                    <p className="m-0 mt-1 text-xs text-[var(--ui-muted-foreground)]">
                      <time
                        dateTime={event.timestamp}
                        title={event.timestamp}
                      >
                        {event.timestampLabel ??
                          formatDateTime(event.timestamp, timezone)}
                      </time>
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        ) : null}

        <DeliveryPromise
          data-slot="order-status-estimate"
          variant="soft"
          state={estimateKnown ? "default" : "unknown"}
          title={
            estimatedLabel ??
            (status === "cancelled" || status === "delivered"
              ? "Delivery"
              : "Estimated delivery")
          }
          copy={resolvedEstimate}
        />

        {updatedAt ? (
          <p
            data-slot="order-status-updated"
            className="m-0 text-xs text-[var(--ui-muted-foreground)]"
          >
            <span>Last updated </span>
            <time dateTime={updatedAt}>
              {updatedAtLabel ?? formatDateTime(updatedAt, timezone)}
            </time>
            {timezone ? <span> ({timezone})</span> : null}
          </p>
        ) : null}

        {hasActions ? (
          <div
            data-slot="order-status-actions"
            role="group"
            aria-label={actionsLabel}
            className="flex flex-wrap items-center gap-2"
          >
            {supportAction}
            {cancelAction}
          </div>
        ) : null}
      </section>
    );
  },
);

OrderStatus.displayName = "OrderStatus";
