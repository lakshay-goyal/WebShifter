import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type FormEventHandler,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Button, Link } from "../actions";
import { AlertTriangle, CheckCircle, Info, Loader } from "../icons";
import { cn } from "../lib/cn";

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/** One field-level message shown in the error summary. `field` is the control id. */
export interface FormValidationError {
  /** Id of the invalid control so the summary link can move focus to it. */
  field: string;
  /** Corrective wording. Used as the link label. */
  message: ReactNode;
  /** Optional destination override for cross-page recovery flows. */
  href?: string;
}

const formValidationVariants = cva("grid min-w-0 gap-5");

const errorSummaryVariants = cva(
  "rounded-[var(--ui-radius-md)] border border-[var(--ui-danger)] bg-[var(--ui-danger-subtle)] p-4 text-[var(--ui-danger)] ui-focus-ring",
);

const formStatusVariants = cva("flex items-start gap-2 text-sm", {
  variants: {
    tone: {
      pending: "text-[var(--ui-muted-foreground)]",
      success: "text-[var(--ui-success)]",
      error: "text-[var(--ui-danger)]",
      info: "text-[var(--ui-info)]",
    },
  },
  defaultVariants: { tone: "info" },
});

export type FormStatusTone = NonNullable<
  VariantProps<typeof formStatusVariants>["tone"]
>;

export interface FormErrorSummaryProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  errors: readonly FormValidationError[];
  /** Summary heading. Keep it neutral: it is announced before the field links. */
  title?: ReactNode;
}

export const FormErrorSummary = forwardRef<HTMLDivElement, FormErrorSummaryProps>(
  ({ className, errors, title = "There is a problem", tabIndex = -1, ...props }, ref) => {
    const headingId = useId();

    if (errors.length === 0) return null;

    return (
      <div
        ref={ref}
        role="alert"
        tabIndex={tabIndex}
        aria-labelledby={headingId}
        data-slot="form-error-summary"
        data-count={errors.length}
        className={cn(errorSummaryVariants(), className)}
        {...props}
      >
        <h2
          id={headingId}
          data-slot="form-error-summary-title"
          className="m-0 text-[var(--ui-font-size-md)] font-semibold leading-snug"
        >
          {title}
        </h2>
        <ul
          data-slot="form-error-summary-list"
          className="mt-2 grid list-disc gap-1 ps-5"
        >
          {errors.map((error, index) => (
            <li key={`${error.field}-${index}`} className="min-w-0">
              <Link
                href={error.href ?? `#${error.field}`}
                variant="inline"
                size="sm"
                className="font-medium"
                onClick={(event) => {
                  // Only intercept same-page links; real hrefs keep normal navigation.
                  if (error.href !== undefined) return;
                  if (typeof document === "undefined") return;
                  const target = document.getElementById(error.field);
                  if (!target) return;
                  event.preventDefault();
                  target.focus();
                }}
              >
                {error.message}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  },
);
FormErrorSummary.displayName = "FormErrorSummary";

export interface FormStatusProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  tone?: FormStatusTone;
  children?: ReactNode;
}

export const FormStatus = forwardRef<HTMLDivElement, FormStatusProps>(
  ({ className, tone = "info", children, ...props }, ref) => {
    if (!hasContent(children)) return null;

    const isError = tone === "error";
    const icon =
      tone === "pending" ? (
        <Loader aria-hidden="true" className="ui-spin size-4 shrink-0" />
      ) : tone === "success" ? (
        <CheckCircle aria-hidden="true" className="size-4 shrink-0" />
      ) : tone === "error" ? (
        <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <Info aria-hidden="true" className="size-4 shrink-0" />
      );

    return (
      <div
        ref={ref}
        role={isError ? "alert" : "status"}
        aria-live={isError ? "assertive" : "polite"}
        aria-atomic="true"
        aria-busy={tone === "pending" || undefined}
        data-slot="form-status"
        data-tone={tone}
        className={cn(formStatusVariants({ tone }), "m-0", className)}
        {...props}
      >
        <span className="mt-0.5 inline-flex shrink-0 items-center">{icon}</span>
        <span className="min-w-0">{children}</span>
      </div>
    );
  },
);
FormStatus.displayName = "FormStatus";

export interface FormValidationProps
  extends Omit<FormHTMLAttributes<HTMLFormElement>, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  errors: readonly FormValidationError[];
  /** Only render this after the caller has confirmed a real success outcome. */
  success?: ReactNode;
  pending?: boolean;
  submitLabel?: ReactNode;
  pendingLabel?: ReactNode;
  errorSummaryTitle?: ReactNode;
  /** Caller-owned submission handler. The component never simulates success. */
  onSubmit: FormEventHandler<HTMLFormElement>;
  children?: ReactNode;
}

export const FormValidation = forwardRef<HTMLFormElement, FormValidationProps>(
  (
    {
      className,
      title,
      description,
      errors = [],
      success,
      pending = false,
      submitLabel = "Submit",
      pendingLabel = "Submitting…",
      errorSummaryTitle,
      onSubmit,
      children,
      ...props
    },
    ref,
  ) => {
    const formId = useId();
    const titleId = `${formId}-title`;
    const descriptionId = `${formId}-description`;
    const summaryRef = useRef<HTMLDivElement | null>(null);
    const previousErrorSignature = useRef("");

    const errorSignature = errors.map((error) => error.field).join("\u0000");

    useEffect(() => {
      if (errorSignature && errorSignature !== previousErrorSignature.current) {
        summaryRef.current?.focus();
      }
      previousErrorSignature.current = errorSignature;
    }, [errorSignature]);

    const showTitle = hasContent(title);
    const showDescription = hasContent(description);
    const showSuccess = !pending && !errors.length && hasContent(success);

    return (
      <form
        ref={ref}
        aria-labelledby={showTitle ? titleId : undefined}
        aria-describedby={showDescription ? descriptionId : undefined}
        aria-busy={pending || undefined}
        data-slot="form-validation"
        data-pending={pending ? "true" : undefined}
        data-state={errors.length > 0 ? "error" : showSuccess ? "success" : "default"}
        onSubmit={onSubmit}
        className={cn(formValidationVariants(), className)}
        {...props}
      >
        {showTitle || showDescription ? (
          <div data-slot="form-validation-header" className="grid gap-1">
            {showTitle ? (
              <h2
                id={titleId}
                data-slot="form-validation-title"
                className="m-0 text-[var(--ui-font-size-xl)] font-semibold leading-tight text-[var(--ui-foreground)]"
              >
                {title}
              </h2>
            ) : null}
            {showDescription ? (
              <p
                id={descriptionId}
                data-slot="form-validation-description"
                className="m-0 text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
              >
                {description}
              </p>
            ) : null}
          </div>
        ) : null}

        <FormErrorSummary
          ref={summaryRef}
          errors={errors}
          title={errorSummaryTitle}
        />

        <div data-slot="form-validation-fields" className="grid min-w-0 gap-4">
          {children}
        </div>

        <div
          data-slot="form-validation-actions"
          className="flex flex-wrap items-center gap-3"
        >
          <Button
            type="submit"
            loading={pending}
            loadingLabel={typeof pendingLabel === "string" ? pendingLabel : "Submitting"}
            className="w-full sm:w-auto"
          >
            {submitLabel}
          </Button>
        </div>

        {pending ? (
          <FormStatus tone="pending">{pendingLabel}</FormStatus>
        ) : showSuccess ? (
          <FormStatus tone="success">{success}</FormStatus>
        ) : null}
      </form>
    );
  },
);
FormValidation.displayName = "FormValidation";
