import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  useRef,
  type FormEvent,
  type FormHTMLAttributes,
  type ReactNode,
} from "react";
import { Loader, Search, X } from "../icons";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const searchInputVariants = cva("flex min-w-0 flex-wrap items-end gap-3", {
  variants: {
    variant: {
      bar: "",
      pill: "",
      minimal: "",
    },
    size: {
      md: "",
      lg: "",
    },
    position: {
      static: "",
      overlay: "",
    },
  },
  defaultVariants: { variant: "bar", size: "md", position: "static" },
});

export interface SearchInputProps
  extends Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit">,
    VariantProps<typeof searchInputVariants> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Query parameter name. Defaults to `q`. */
  name?: string;
  onSubmit?: (value: string, event: FormEvent<HTMLFormElement>) => void;
  loading?: boolean;
  clearable?: boolean;
  placeholder?: string;
  label?: ReactNode;
  /** Suggestion content rendered under the field in flow or as an overlay. */
  suggestions?: ReactNode;
  status?: ReactNode;
  inputClassName?: string;
  buttonClassName?: string;
}

export const SearchInput = forwardRef<HTMLFormElement, SearchInputProps>(
  (
    {
      className,
      variant,
      size,
      position,
      value,
      defaultValue,
      onValueChange,
      name = "q",
      onSubmit,
      loading = false,
      clearable = true,
      placeholder,
      label,
      suggestions,
      status,
      inputClassName,
      buttonClassName,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [currentValue, setCurrentValue] = useControllableState<string>({
      prop: value,
      defaultProp: defaultValue ?? "",
      onChange: onValueChange,
    });

    const accessibleName =
      typeof label === "string" ? label : "Search";

    return (
      <form
        ref={ref}
        role="search"
        aria-label={accessibleName}
        data-slot="search-input"
        data-variant={variant ?? "bar"}
        data-size={size ?? "md"}
        data-position={position ?? "static"}
        aria-busy={loading || undefined}
        className={cn(searchInputVariants({ variant, size, position }), className)}
        onSubmit={(event) => {
          if (onSubmit) {
            event.preventDefault();
            onSubmit(currentValue, event);
          }
        }}
        {...props}
      >
        <div
          data-slot="search-input-field"
          className="relative min-w-0 flex-1 basis-56"
        >
          <label
            htmlFor={inputId}
            data-slot="search-input-label"
            className={cn(
              "mb-2 block text-sm font-semibold text-[var(--ui-foreground)]",
              label === undefined && "sr-only",
            )}
          >
            {label ?? "Search"}
          </label>

          <div className="relative min-w-0">
            <span
              data-slot="search-input-icon"
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-1/2 inline-flex -translate-y-1/2 items-center justify-center text-[var(--ui-muted-foreground)] [&_svg]:size-5",
                variant === "minimal" ? "start-0" : "start-3",
              )}
            >
              <Search />
            </span>

            <input
              ref={inputRef}
              id={inputId}
              type="search"
              name={name}
              value={currentValue}
              placeholder={placeholder}
              data-slot="search-input-control"
              className={cn(
                "w-full min-w-0 rounded-[var(--ui-radius-input)] border border-[var(--ui-input)] bg-[var(--ui-card)] text-[var(--ui-foreground)] ui-focus-ring placeholder:text-[color-mix(in_oklab,var(--ui-muted-foreground)_80%,transparent)] [&::-webkit-search-cancel-button]:appearance-none focus-visible:border-[var(--ui-primary)]",
                size === "lg"
                  ? "min-h-[var(--ui-control-height-lg)] px-5 py-3 ps-11 pe-11 text-lg"
                  : "min-h-[var(--ui-control-height-md)] px-4 py-2.5 ps-10 pe-10 text-base",
                variant === "pill" && "rounded-full",
                variant === "minimal" &&
                  "rounded-none border-0 border-b border-[var(--ui-input)] bg-transparent focus-visible:border-[var(--ui-primary)]",
                loading && "cursor-progress",
                inputClassName,
              )}
              onChange={(event) => setCurrentValue(event.target.value)}
            />

            {clearable && currentValue.length > 0 ? (
              <button
                type="button"
                aria-label="Clear search"
                data-slot="search-input-clear"
                className="absolute end-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--ui-muted-foreground)] transition-colors ui-focus-ring hover:bg-[var(--ui-subtle)] hover:text-[var(--ui-foreground)]"
                onClick={() => {
                  setCurrentValue("");
                  inputRef.current?.focus();
                }}
              >
                <X className="size-4" />
              </button>
            ) : null}

            {suggestions !== undefined ? (
              <div
                data-slot="search-input-suggestions"
                data-position={position ?? "static"}
                className={cn(
                  "mt-2 rounded-[var(--ui-radius-input)] border border-[var(--ui-border)] bg-[var(--ui-popover)] p-2 text-[var(--ui-popover-foreground)] shadow-[var(--ui-shadow-md)]",
                  position === "overlay" &&
                    "absolute inset-x-0 top-full z-50 mt-1",
                )}
              >
                {suggestions}
              </div>
            ) : null}
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          aria-label={
            loading ? `${accessibleName}, loading results` : accessibleName
          }
          data-slot="search-input-submit"
          className={cn(
            "inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--ui-radius-button)] bg-[var(--ui-primary)] px-5 text-sm font-medium text-[var(--ui-primary-foreground)] transition-colors ui-focus-ring hover:bg-[var(--ui-primary-hover)] disabled:pointer-events-none disabled:opacity-50",
            size === "lg"
              ? "min-h-[var(--ui-control-height-lg)] px-6 text-base"
              : "min-h-[var(--ui-control-height-md)]",
            variant === "pill" && "rounded-full",
            variant === "minimal" &&
              "bg-transparent text-[var(--ui-primary)] hover:bg-[var(--ui-subtle)]",
            buttonClassName,
          )}
        >
          {loading ? <Loader className="size-4 ui-spin" /> : null}
          Search
        </button>

        {status !== undefined ? (
          <p
            role="status"
            data-slot="search-input-status"
            className="m-0 basis-full text-sm text-[var(--ui-muted-foreground)]"
          >
            {status}
          </p>
        ) : null}
      </form>
    );
  },
);
SearchInput.displayName = "SearchInput";

export { searchInputVariants };
export type SearchInputVariant = NonNullable<
  VariantProps<typeof searchInputVariants>["variant"]
>;
export type SearchInputSize = NonNullable<
  VariantProps<typeof searchInputVariants>["size"]
>;
export type SearchInputPosition = NonNullable<
  VariantProps<typeof searchInputVariants>["position"]
>;
