import { cva, type VariantProps } from "class-variance-authority";
import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type HTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
} from "react";
import { AlertTriangle } from "../icons";
import { cn } from "../lib/cn";

const fieldVariants = cva("min-w-0", {
  variants: {
    variant: {
      stacked: "grid gap-2",
      /** The label column collapses below 30rem so a short label never squeezes the control. */
      horizontal:
        "grid gap-1 sm:grid-cols-[minmax(4.5rem,7rem)_minmax(0,1fr)] sm:items-start sm:gap-x-4",
      inset:
        "grid gap-2 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-subtle)] p-4",
      inline: "flex flex-wrap items-center gap-x-4 gap-y-1",
    },
  },
  defaultVariants: { variant: "stacked" },
});

type FieldControlChildProps = {
  id?: string;
  disabled?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-required"?: boolean | "true" | "false";
};

export interface FieldProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof fieldVariants> {
  /** Visible question. Omit when the control supplies its own label. */
  label?: ReactNode;
  /** Persistent guidance, always associated with the control. */
  description?: ReactNode;
  /** Specific correction. Rendering is conditional — empty messages are noise. */
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  /** Character count or any preformatted counter content. */
  counter?: ReactNode;
  /** When set beside a numeric counter, renders as `counter/counterMax`. */
  counterMax?: number;
  counterState?: "default" | "limit";
  /** Id of the control the label points at. Generated and injected when omitted. */
  htmlFor?: string;
  children?: ReactNode;
  actions?: ReactNode;
  state?: "default" | "error" | "disabled" | "success";
}

export const Field = forwardRef<HTMLDivElement, FieldProps>(
  (
    {
      className,
      variant,
      state = "default",
      label,
      description,
      error,
      required = false,
      optional = false,
      counter,
      counterMax,
      counterState = "default",
      htmlFor,
      children,
      actions,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const child = isValidElement<FieldControlChildProps>(children) ? children : null;
    const controlId = htmlFor ?? child?.props.id ?? generatedId;
    const descriptionId = `${generatedId}-description`;
    const errorId = `${generatedId}-error`;
    const counterId = `${generatedId}-counter`;

    const describedBy =
      [
        description !== undefined ? descriptionId : null,
        error !== undefined ? errorId : null,
        counter !== undefined ? counterId : null,
      ]
        .filter(Boolean)
        .join(" ") || undefined;

    let control: ReactNode = children;
    if (child) {
      const existingDescribedBy = child.props["aria-describedby"];
      control = cloneElement(child, {
        id: child.props.id ?? controlId,
        "aria-describedby":
          [existingDescribedBy, describedBy].filter(Boolean).join(" ") || undefined,
        "aria-invalid":
          child.props["aria-invalid"] ?? (state === "error" ? true : undefined),
        "aria-required":
          child.props["aria-required"] ?? (required ? true : undefined),
      });
    }

    const labelBlock = label !== undefined ? (
      <FieldLabel
        htmlFor={controlId}
        className={cn(
          variant === "horizontal" && "sm:pt-3",
          variant === "inline" && "max-w-[min(45%,12rem)] shrink-0",
          state === "error" && "text-[var(--ui-danger)]",
          state === "disabled" && "text-[var(--ui-muted-foreground)]",
        )}
      >
        {label}
        {required ? (
          <>
            <span aria-hidden="true" className="ms-0.5 text-[var(--ui-danger)]">
              *
            </span>
            <span className="sr-only"> (required)</span>
          </>
        ) : null}
        {optional ? (
          <span
            data-slot="field-optional"
            className="ms-2 text-sm font-normal text-[var(--ui-muted-foreground)]"
          >
            Optional
          </span>
        ) : null}
      </FieldLabel>
    ) : null;

    const metaBlock =
      description !== undefined || counter !== undefined ? (
        <div
          data-slot="field-meta"
          className={cn(
            "flex flex-wrap items-baseline justify-between gap-2",
            variant === "inline" && "basis-full",
          )}
        >
          {description !== undefined ? (
            <FieldDescription
              id={descriptionId}
              className={cn(
                state === "disabled" && "text-[var(--ui-muted-foreground)]",
              )}
            >
              {description}
            </FieldDescription>
          ) : (
            <span />
          )}
          {counter !== undefined ? (
            <span
              id={counterId}
              data-slot="field-counter"
              data-state={counterState}
              className={cn(
                "ms-auto whitespace-nowrap text-sm tabular-nums text-[var(--ui-muted-foreground)]",
                counterState === "limit" &&
                  "font-semibold text-[var(--ui-danger)]",
              )}
            >
              {typeof counter === "number" && typeof counterMax === "number"
                ? `${counter}/${counterMax}`
                : counter}
            </span>
          ) : null}
        </div>
      ) : null;

    const errorBlock =
      error !== undefined ? <FieldError id={errorId}>{error}</FieldError> : null;

    const actionsBlock = actions !== undefined ? (
      <div
        data-slot="field-actions"
        className={cn("flex items-center gap-2", variant === "inline" && "basis-full")}
      >
        {actions}
      </div>
    ) : null;

    const controlBlock = (
      <FieldControl className={cn(variant === "inline" && "flex-1 basis-40")}>
        {control}
        {variant === "horizontal" ? metaBlock : null}
        {variant === "horizontal" ? errorBlock : null}
        {variant === "horizontal" ? actionsBlock : null}
      </FieldControl>
    );

    return (
      <div
        ref={ref}
        id={id}
        data-slot="field"
        data-variant={variant ?? "stacked"}
        data-state={state}
        className={cn(fieldVariants({ variant }), className)}
        {...props}
      >
        {labelBlock}
        {controlBlock}
        {variant === "horizontal" ? null : metaBlock}
        {variant === "horizontal" ? null : errorBlock}
        {variant === "horizontal" ? null : actionsBlock}
      </div>
    );
  },
);
Field.displayName = "Field";

export interface FieldLabelProps extends LabelHTMLAttributes<HTMLLabelElement> {}

export const FieldLabel = forwardRef<HTMLLabelElement, FieldLabelProps>(
  ({ className, ...props }, ref) => (
    <label
      ref={ref}
      data-slot="field-label"
      className={cn(
        "block text-sm font-semibold text-[var(--ui-foreground)]",
        className,
      )}
      {...props}
    />
  ),
);
FieldLabel.displayName = "FieldLabel";

export const FieldControl = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="field-control"
      className={cn("grid min-w-0 gap-2", className)}
      {...props}
    />
  ),
);
FieldControl.displayName = "FieldControl";

export interface FieldDescriptionProps
  extends HTMLAttributes<HTMLParagraphElement> {}

export const FieldDescription = forwardRef<
  HTMLParagraphElement,
  FieldDescriptionProps
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    data-slot="field-description"
    className={cn(
      "m-0 text-sm text-[var(--ui-muted-foreground)]",
      className,
    )}
    {...props}
  />
));
FieldDescription.displayName = "FieldDescription";

export interface FieldErrorProps extends HTMLAttributes<HTMLParagraphElement> {
  icon?: ReactNode;
}

export const FieldError = forwardRef<HTMLParagraphElement, FieldErrorProps>(
  ({ className, icon, children, ...props }, ref) => (
    <p
      ref={ref}
      data-slot="field-error"
      className={cn(
        "m-0 flex items-start gap-1 text-sm text-[var(--ui-danger)]",
        className,
      )}
      {...props}
    >
      {icon !== null ? (
        <span
          data-slot="field-error-icon"
          className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center"
        >
          {icon ?? <AlertTriangle className="size-4" />}
        </span>
      ) : null}
      <span>{children}</span>
    </p>
  ),
);
FieldError.displayName = "FieldError";

export { fieldVariants };
export type FieldVariant = NonNullable<
  VariantProps<typeof fieldVariants>["variant"]
>;
