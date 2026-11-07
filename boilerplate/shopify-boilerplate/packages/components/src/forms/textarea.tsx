import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type ChangeEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const textareaVariants = cva(
  "block w-full min-w-0 rounded-[var(--ui-radius-input)] text-[var(--ui-foreground)] transition-colors ui-focus-ring placeholder:text-[color-mix(in_oklab,var(--ui-muted-foreground)_80%,transparent)] disabled:cursor-not-allowed disabled:opacity-55 read-only:bg-[var(--ui-subtle)]",
  {
    variants: {
      variant: {
        outline:
          "border border-[var(--ui-input)] bg-[var(--ui-card)] focus-visible:border-[var(--ui-primary)]",
        filled:
          "border border-transparent bg-[var(--ui-muted)] focus-visible:border-[var(--ui-primary)]",
        underline:
          "rounded-none border-0 border-b border-[var(--ui-input)] bg-transparent focus-visible:border-[var(--ui-primary)]",
      },
      resize: {
        none: "resize-none",
        vertical: "resize-y",
        auto: "resize-none overflow-y-auto [field-sizing:content]",
      },
    },
    defaultVariants: { variant: "outline", resize: "vertical" },
  },
);

export interface TextareaProps
  extends Omit<
      TextareaHTMLAttributes<HTMLTextAreaElement>,
      "value" | "defaultValue" | "onChange" | "rows"
    >,
    VariantProps<typeof textareaVariants> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onChange?: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  rows?: number;
  maxLength?: number;
  state?: "default" | "success" | "error";
  invalid?: boolean;
  counter?: boolean | ReactNode;
  counterState?: "default" | "limit";
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      wrapperClassName,
      variant,
      resize,
      rows = 4,
      maxLength,
      state = "default",
      invalid = false,
      counter,
      counterState = "default",
      value,
      defaultValue,
      onValueChange,
      onChange,
      id,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const counterId = `${generatedId}-counter`;
    const [currentValue, setCurrentValue] = useControllableState<string>({
      prop: value,
      defaultProp: defaultValue ?? "",
      onChange: onValueChange,
    });

    const isInvalid = invalid || state === "error";
    const showCounter = counter !== undefined && counter !== false;
    const effectiveCounterState =
      counterState === "limit" ||
      (counter === true &&
        maxLength !== undefined &&
        currentValue.length >= maxLength)
        ? "limit"
        : "default";
    const describedBy =
      [ariaDescribedBy, showCounter ? counterId : null].filter(Boolean).join(" ") ||
      undefined;

    const counterContent =
      typeof counter === "boolean"
        ? maxLength !== undefined
          ? `${currentValue.length}/${maxLength}`
          : currentValue.length
        : counter;

    return (
      <div
        data-slot="textarea"
        data-variant={variant ?? "outline"}
        data-resize={resize ?? "vertical"}
        data-state={isInvalid ? "invalid" : state}
        className={cn("grid min-w-0 gap-2", wrapperClassName)}
      >
        <textarea
          ref={ref}
          id={id}
          rows={rows}
          maxLength={maxLength}
          value={currentValue}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          data-slot="textarea-field"
          className={cn(
            textareaVariants({ variant, resize }),
            "min-h-[8rem] px-4 py-3 leading-relaxed",
            variant === "underline" && "px-0",
            isInvalid &&
              "border-[var(--ui-danger)] focus-visible:border-[var(--ui-danger)]",
            state === "success" &&
              "border-[var(--ui-success)] focus-visible:border-[var(--ui-success)]",
            className,
          )}
          onChange={(event) => {
            setCurrentValue(event.target.value);
            onChange?.(event);
          }}
          {...props}
        />

        {showCounter ? (
          <div
            data-slot="textarea-counter"
            data-state={effectiveCounterState}
            className={cn(
              "flex flex-wrap items-baseline justify-between gap-2 text-sm text-[var(--ui-muted-foreground)]",
              effectiveCounterState === "limit" &&
                "font-semibold text-[var(--ui-danger)]",
            )}
          >
            <span className="tabular-nums">{counterContent}</span>
          </div>
        ) : null}
      </div>
    );
  },
);
Textarea.displayName = "Textarea";

export { textareaVariants };
export type TextareaVariant = NonNullable<
  VariantProps<typeof textareaVariants>["variant"]
>;
export type TextareaResize = NonNullable<
  VariantProps<typeof textareaVariants>["resize"]
>;
