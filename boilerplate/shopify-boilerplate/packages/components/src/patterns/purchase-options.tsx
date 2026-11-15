import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type FieldsetHTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const purchaseOptionsVariants = cva("m-0 min-w-0 border-0 p-0", {
  variants: {
    variant: {
      "radio-cards": "",
      compact: "",
    },
  },
  defaultVariants: { variant: "radio-cards" },
});

const purchaseOptionVariants = cva(
  "relative flex min-w-0 items-start gap-3 text-[var(--ui-foreground)] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ui-ring)] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[var(--ui-background)]",
  {
    variants: {
      variant: {
        "radio-cards":
          "rounded-[var(--ui-purchase-options-radius,var(--ui-radius-card))] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4",
        compact:
          "border-b border-[var(--ui-border)] px-1 py-3 last:border-b-0",
      },
      selected: {
        true: "",
        false: "",
      },
      disabled: {
        true: "cursor-not-allowed opacity-55",
        false: "cursor-pointer",
      },
    },
    compoundVariants: [
      {
        variant: "radio-cards",
        selected: true,
        class:
          "border-[var(--ui-primary)] bg-[var(--ui-purchase-options-selected-surface,var(--ui-accent))] ring-1 ring-[var(--ui-primary)]",
      },
      {
        variant: "radio-cards",
        selected: false,
        disabled: false,
        class: "hover:border-[var(--ui-border-strong)]",
      },
      {
        variant: "compact",
        selected: true,
        class: "bg-[var(--ui-purchase-options-selected-surface,var(--ui-accent))]",
      },
    ],
    defaultVariants: {
      variant: "radio-cards",
      selected: false,
      disabled: false,
    },
  },
);

export type PurchaseOptionsVariant = NonNullable<
  VariantProps<typeof purchaseOptionsVariants>["variant"]
>;
export type PurchaseOptionKind = "one-time" | "subscription" | "bundle" | "group";

export interface PurchaseOption {
  /** Real caller-owned identifier; the pattern does not turn it into a cart line. */
  id: string;
  kind: PurchaseOptionKind;
  label: ReactNode;
  description?: ReactNode;
  /** Localized Price or purchase terms supplied from authoritative data. */
  price?: ReactNode;
  /** Exact supplied cadence/unit suffix; no recurring interval is inferred. */
  priceSuffix?: ReactNode;
  badge?: ReactNode;
  /** Optional per-option controlled state, alternative to `selectedId`. */
  selected?: boolean;
  disabled?: boolean;
  /** Called with the option id only after a native radio selection. */
  onChange?: (id: string) => void;
}

export interface PurchaseOptionsProps
  extends Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, "onChange"> {
  variant?: PurchaseOptionsVariant;
  label: ReactNode;
  description?: ReactNode;
  options: readonly PurchaseOption[];
  name?: string;
  selectedId?: string;
  defaultSelectedId?: string;
  onSelectedIdChange?: (id: string) => void;
  /** Supplemental group-level callback; selection remains caller-owned. */
  onChange?: (id: string, option: PurchaseOption) => void;
}

export const PurchaseOptions = forwardRef<HTMLFieldSetElement, PurchaseOptionsProps>(
  (
    {
      className,
      variant = "radio-cards",
      label,
      description,
      options,
      name,
      selectedId,
      defaultSelectedId,
      onSelectedIdChange,
      onChange,
      disabled = false,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const resolvedName = name ?? `${generatedId}-purchase-option`;
    const descriptionId = description !== undefined ? `${generatedId}-description` : undefined;
    const hasOptionControlledState = options.some((option) => option.selected !== undefined);
    const optionSelectedId = options.find((option) => option.selected === true)?.id;
    const [resolvedSelectedId, setSelectedId] = useControllableState<string>({
      prop: selectedId ?? (hasOptionControlledState ? optionSelectedId ?? "" : undefined),
      defaultProp: defaultSelectedId ?? "",
      onChange: onSelectedIdChange,
    });

    const selectOption = (option: PurchaseOption) => {
      if (disabled || option.disabled) return;
      setSelectedId(option.id);
      option.onChange?.(option.id);
      onChange?.(option.id, option);
    };

    return (
      <fieldset
        ref={ref}
        data-slot="purchase-options"
        data-variant={variant}
        disabled={disabled}
        aria-describedby={descriptionId}
        className={cn(purchaseOptionsVariants({ variant }), className)}
        {...props}
      >
        <legend className="m-0 p-0 text-[var(--ui-font-size-sm)] font-semibold text-[var(--ui-foreground)]">
          {label}
        </legend>
        {description !== undefined && description !== null ? (
          <div
            id={descriptionId}
            data-slot="purchase-options-description"
            className="mt-1 text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
          >
            {description}
          </div>
        ) : null}

        <div
          data-slot="purchase-options-list"
          className={cn(
            "mt-3 grid min-w-0",
            variant === "radio-cards" ? "gap-3" : "border-t border-[var(--ui-border)]",
          )}
        >
          {options.map((option, index) => {
            const selected = resolvedSelectedId === option.id;
            const optionDisabled = disabled || option.disabled === true;
            const inputId = `${generatedId}-option-${index}`;

            return (
              <label
                key={option.id}
                htmlFor={inputId}
                data-slot="purchase-option"
                data-kind={option.kind}
                data-state={optionDisabled ? "disabled" : selected ? "selected" : "idle"}
                data-selected={selected ? "true" : undefined}
                data-disabled={optionDisabled ? "true" : undefined}
                className={purchaseOptionVariants({
                  variant,
                  selected,
                  disabled: optionDisabled,
                })}
              >
                <input
                  id={inputId}
                  type="radio"
                  name={resolvedName}
                  value={option.id}
                  checked={selected}
                  disabled={optionDisabled}
                  onChange={() => selectOption(option)}
                  className="ui-focus-ring mt-0.5 size-4 shrink-0 accent-[var(--ui-primary)]"
                />
                <span className="grid min-w-0 flex-1 gap-1.5">
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="min-w-0 font-medium leading-snug">{option.label}</span>
                    {option.badge !== undefined && option.badge !== null ? (
                      <span data-slot="purchase-option-badge">{option.badge}</span>
                    ) : null}
                  </span>
                  {option.description !== undefined && option.description !== null ? (
                    <span
                      data-slot="purchase-option-description"
                      className="block text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
                    >
                      {option.description}
                    </span>
                  ) : null}
                </span>
                {option.price !== undefined && option.price !== null ? (
                  <span
                    data-slot="purchase-option-price"
                    className="flex shrink-0 flex-wrap items-baseline justify-end gap-x-1 text-sm"
                  >
                    <span>{option.price}</span>
                    {option.priceSuffix !== undefined && option.priceSuffix !== null ? (
                      <span
                        data-slot="purchase-option-price-suffix"
                        className="text-xs text-[var(--ui-muted-foreground)]"
                      >
                        {option.priceSuffix}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </label>
            );
          })}
        </div>
      </fieldset>
    );
  },
);
PurchaseOptions.displayName = "PurchaseOptions";

export { purchaseOptionsVariants };
