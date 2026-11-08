import { cva } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type ChangeEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

export type VariantPickerVariant =
  | "chips"
  | "swatches"
  | "image-swatches"
  | "tiles"
  | "dropdown";
export type VariantPickerSize = "sm" | "md";

export interface VariantOption {
  value: string;
  label: string;
  /** Real availability from product data. Defaults to available. */
  available?: boolean;
  color?: string;
  image?: string;
  description?: string;
  price?: ReactNode;
}

const pickerVariants = cva("min-w-0 border-0 p-0 text-[var(--ui-foreground)]", {
  variants: {
    size: {
      sm: "text-xs",
      md: "text-sm",
    },
  },
  defaultVariants: { size: "md" },
});

const optionsVariants = cva("", {
  variants: {
    variant: {
      chips: "flex flex-wrap gap-2",
      swatches: "flex flex-wrap gap-2",
      "image-swatches": "flex flex-wrap gap-2",
      tiles: "grid grid-cols-[repeat(auto-fit,minmax(min(14rem,100%),1fr))] gap-2",
      dropdown: "hidden",
    },
  },
  defaultVariants: { variant: "chips" },
});

const optionVariants = cva(
  "relative inline-flex cursor-pointer select-none items-center gap-2 border border-[var(--ui-border)] bg-[var(--ui-background)] text-left text-[var(--ui-foreground)] transition-[border-color,background-color,color] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ui-ring)] has-[:focus-visible]:ring-offset-2 data-[available=false]:cursor-not-allowed data-[available=false]:bg-[var(--ui-muted)] data-[available=false]:text-[var(--ui-muted-foreground)]",
  {
    variants: {
      variant: {
        chips: "min-h-11 rounded-[var(--ui-radius-button)] px-3 py-1.5",
        swatches: "min-h-11 rounded-[var(--ui-radius-full)] py-1 pl-1.5 pr-3",
        "image-swatches": "min-h-11 rounded-[var(--ui-radius-full)] py-1 pl-1 pr-3",
        tiles: "min-h-11 w-full flex-col items-start rounded-[var(--ui-radius-button)] p-3",
        dropdown: "hidden",
      },
      size: {
        sm: "min-h-9 text-xs [@media(pointer:coarse)]:min-h-11",
        md: "min-h-11 text-sm",
      },
    },
    defaultVariants: { variant: "chips", size: "md" },
  },
);

const selectVariants = cva(
  "w-full max-w-full rounded-[var(--ui-radius-button)] border border-[var(--ui-input)] bg-[var(--ui-background)] px-3 text-[var(--ui-foreground)] ui-focus-ring",
  {
    variants: {
      size: {
        sm: "h-[var(--ui-control-height-sm)] text-sm",
        md: "h-[var(--ui-control-height-md)] text-sm",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export interface VariantPickerProps
  extends Omit<HTMLAttributes<HTMLFieldSetElement>, "onChange" | "defaultValue"> {
  variant?: VariantPickerVariant;
  size?: VariantPickerSize;
  /** Option group name, e.g. "Size". Rendered as the fieldset legend. */
  label: string;
  options: VariantOption[];
  selected?: string | string[];
  defaultSelected?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  /** Adapter-owned availability or combination note. */
  note?: ReactNode;
  multiple?: boolean;
  name?: string;
  disabled?: boolean;
  /** Visible group label for the dropdown variant. */
  placeholder?: string;
}

function toArray(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : [value];
}

export const VariantPicker = forwardRef<HTMLFieldSetElement, VariantPickerProps>(
  (
    {
      className,
      variant = "chips",
      size = "md",
      label,
      options,
      selected,
      defaultSelected,
      onValueChange,
      note,
      multiple = false,
      name,
      disabled = false,
      placeholder = "Select an option",
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const groupName = name ?? `${generatedId}-variant`;
    const selectId = `${generatedId}-variant-select`;

    const [values, setValues] = useControllableState<string[]>({
      prop: toArray(selected),
      defaultProp: toArray(defaultSelected) ?? [],
      onChange: (next) => onValueChange?.(multiple ? next : (next[0] ?? "")),
    });

    const isSelected = (value: string) => values.includes(value);

    const handleSelect = (value: string) => {
      if (multiple) {
        setValues((previous) =>
          previous.includes(value)
            ? previous.filter((entry) => entry !== value)
            : [...previous, value],
        );
        return;
      }
      setValues([value]);
    };

    const handleSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
      if (multiple) {
        setValues(Array.from(event.target.selectedOptions, (option) => option.value));
        return;
      }
      setValues([event.target.value]);
    };

    const renderSwatch = (option: VariantOption, checked: boolean) => {
      if (variant === "image-swatches" && option.image) {
        return (
          <img
            src={option.image}
            alt=""
            width={40}
            height={40}
            className={cn(
              "h-7 w-7 shrink-0 rounded-[var(--ui-radius-sm)] border border-[var(--ui-border)] object-cover",
              checked &&
                "ring-2 ring-[var(--ui-foreground)] ring-offset-2 ring-offset-[var(--ui-card)]",
            )}
          />
        );
      }
      if (variant === "swatches" || variant === "image-swatches") {
        return (
          <span
            aria-hidden="true"
            data-slot="variant-swatch"
            className={cn(
              "h-7 w-7 shrink-0 rounded-[var(--ui-radius-full)] border border-[var(--ui-border-strong)]",
              checked &&
                "ring-2 ring-[var(--ui-foreground)] ring-offset-2 ring-offset-[var(--ui-card)]",
            )}
            style={{ backgroundColor: option.color ?? "var(--ui-muted)" }}
          />
        );
      }
      return null;
    };

    const selectedStyles =
      variant === "swatches" || variant === "image-swatches"
        ? "data-[selected=true]:border-[var(--ui-border)] data-[selected=true]:bg-[var(--ui-card)] data-[selected=true]:text-[var(--ui-foreground)]"
        : "data-[selected=true]:border-[var(--ui-foreground)] data-[selected=true]:bg-[var(--ui-foreground)] data-[selected=true]:text-[var(--ui-background)]";

    return (
      <fieldset
        ref={ref}
        data-slot="variant-picker"
        data-variant={variant}
        data-size={size}
        data-state={values.length > 0 ? "selected" : "unselected"}
        disabled={disabled}
        className={cn(pickerVariants({ size }), className)}
        {...props}
      >
        <legend className="mb-1 text-sm font-medium text-[var(--ui-foreground)]">{label}</legend>

        {variant === "dropdown" ? (
          <>
            <label htmlFor={selectId} className="sr-only">
              {label}
            </label>
            <select
              id={selectId}
              name={groupName}
              className={selectVariants({ size })}
              value={multiple ? values : (values[0] ?? "")}
              multiple={multiple}
              disabled={disabled}
              onChange={handleSelectChange}
            >
              {!multiple ? (
                <option value="" disabled>
                  {placeholder}
                </option>
              ) : null}
              {options.map((option) => {
                const available = option.available !== false;
                return (
                  <option key={option.value} value={option.value} disabled={!available}>
                    {available ? option.label : `${option.label} — Sold out`}
                  </option>
                );
              })}
            </select>
          </>
        ) : (
          <div data-slot="variant-options" className={optionsVariants({ variant })}>
            {options.map((option) => {
              const available = option.available !== false;
              const checked = isSelected(option.value);
              const inputType = multiple ? "checkbox" : "radio";
              return (
                <label
                  key={option.value}
                  data-slot="variant-option"
                  data-value={option.value}
                  data-available={available ? "true" : "false"}
                  data-selected={checked ? "true" : "false"}
                  className={cn(
                    "group",
                    optionVariants({ variant, size }),
                    selectedStyles,
                    !available && "cursor-not-allowed",
                  )}
                >
                  <input
                    type={inputType}
                    className="sr-only"
                    name={groupName}
                    value={option.value}
                    checked={checked}
                    disabled={!available || disabled}
                    onChange={() => handleSelect(option.value)}
                  />
                  {renderSwatch(option, checked)}
                  <span className="inline-flex min-w-0 flex-col">
                    <span
                      data-slot="variant-label"
                      className="min-w-0 [overflow-wrap:anywhere] group-data-[available=false]:line-through"
                    >
                      {option.label}
                    </span>
                    {variant === "tiles" && option.description ? (
                      <span
                        data-slot="variant-description"
                        className="text-xs text-[var(--ui-muted-foreground)] group-data-[available=false]:no-underline group-data-[selected=true]:text-[color-mix(in_srgb,var(--ui-background)_78%,transparent)]"
                      >
                        {option.description}
                      </span>
                    ) : null}
                    {variant === "tiles" && option.price ? (
                      <span
                        data-slot="variant-price"
                        className="text-xs font-medium group-data-[selected=true]:text-[color-mix(in_srgb,var(--ui-background)_90%,transparent)]"
                      >
                        {option.price}
                      </span>
                    ) : null}
                  </span>
                  {!available ? (
                    <span
                      data-slot="variant-stock"
                      className="text-xs font-medium text-[var(--ui-danger)] no-underline group-data-[selected=true]:text-[color-mix(in_srgb,var(--ui-background)_78%,transparent)]"
                    >
                      Sold out
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        )}

        {note ? (
          <p data-slot="variant-note" className="mt-2 text-xs text-[var(--ui-warning)]">
            {note}
          </p>
        ) : null}
      </fieldset>
    );
  },
);
VariantPicker.displayName = "VariantPicker";

export { pickerVariants as variantPickerVariants, optionVariants as variantOptionVariants };
