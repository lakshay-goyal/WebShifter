import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useContext,
  type HTMLAttributes,
  type TableHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from "react";
import { cn } from "../lib/cn";

const tableVariants = cva("w-full border-collapse text-left", {
  variants: {
    variant: {
      standard: "",
      striped: "",
      minimal: "",
      cards: "block",
    },
    size: {
      sm: "text-xs",
      md: "text-[var(--ui-font-size-sm)]",
    },
  },
  defaultVariants: { variant: "standard", size: "md" },
});

type TableVariant = NonNullable<VariantProps<typeof tableVariants>["variant"]>;
type TableSize = NonNullable<VariantProps<typeof tableVariants>["size"]>;

interface TableContextValue {
  variant: TableVariant;
  size: TableSize;
  sticky: boolean;
}

const TableContext = createContext<TableContextValue>({
  variant: "standard",
  size: "md",
  sticky: false,
});

export interface TableProps
  extends TableHTMLAttributes<HTMLTableElement>,
    VariantProps<typeof tableVariants> {
  sticky?: boolean;
  /** Accessible name for the scrollable region. */
  label?: string;
  containerClassName?: string;
}

export const Table = forwardRef<HTMLTableElement, TableProps>(
  (
    { className, containerClassName, variant, size, sticky = false, label, ...props },
    ref,
  ) => {
    const resolvedVariant = variant ?? "standard";
    const contextValue: TableContextValue = {
      variant: resolvedVariant,
      size: size ?? "md",
      sticky,
    };

    return (
      <TableContext.Provider value={contextValue}>
        <div
          data-slot="table-container"
          role="region"
          aria-label={label ?? "Table"}
          tabIndex={0}
          className={cn(
            "ui-focus-ring relative w-full rounded-[var(--ui-radius-md)]",
            resolvedVariant === "cards" ? "overflow-visible" : "overflow-x-auto",
            containerClassName,
          )}
        >
          <table
            ref={ref}
            data-slot="table"
            data-variant={resolvedVariant}
            data-size={size ?? "md"}
            data-sticky={sticky ? "true" : undefined}
            className={cn(tableVariants({ variant, size }), className)}
            {...props}
          />
        </div>
      </TableContext.Provider>
    );
  },
);
Table.displayName = "Table";

export interface TableHeaderProps extends HTMLAttributes<HTMLTableSectionElement> {}

export const TableHeader = forwardRef<HTMLTableSectionElement, TableHeaderProps>(
  ({ className, ...props }, ref) => {
    const context = useContext(TableContext);
    const headerBackground =
      context.variant === "minimal" ? "bg-[var(--ui-card)]" : "bg-[var(--ui-muted)]";

    return (
      <thead
        ref={ref}
        data-slot="table-header"
        className={cn(
          context.variant === "minimal"
            ? "border-b border-[var(--ui-border)] bg-transparent"
            : "border-b border-[var(--ui-border)]",
          context.variant !== "minimal" && headerBackground,
          context.variant === "cards" && "sr-only",
          context.sticky &&
            "[&>tr>th]:sticky [&>tr>th]:top-0 [&>tr>th]:z-10 [&>tr>th]:bg-[var(--ui-muted)]",
          context.sticky && context.variant === "minimal" && "[&>tr>th]:bg-[var(--ui-card)]",
          className,
        )}
        {...props}
      />
    );
  },
);
TableHeader.displayName = "TableHeader";

export interface TableBodyProps extends HTMLAttributes<HTMLTableSectionElement> {}

export const TableBody = forwardRef<HTMLTableSectionElement, TableBodyProps>(
  ({ className, ...props }, ref) => {
    const context = useContext(TableContext);
    return (
      <tbody
        ref={ref}
        data-slot="table-body"
        className={cn(context.variant === "cards" && "block space-y-3", className)}
        {...props}
      />
    );
  },
);
TableBody.displayName = "TableBody";

export interface TableRowProps extends HTMLAttributes<HTMLTableRowElement> {}

export const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(
  ({ className, ...props }, ref) => {
    const context = useContext(TableContext);

    return (
      <tr
        ref={ref}
        data-slot="table-row"
        data-state={context.variant === "cards" ? "card" : undefined}
        className={cn(
          "transition-colors",
          context.variant === "standard" &&
            "border-b border-[var(--ui-border)] last:border-b-0 hover:bg-[var(--ui-muted)]",
          context.variant === "striped" &&
            "border-b border-[var(--ui-border)] last:border-b-0 even:bg-[var(--ui-muted)] hover:bg-[var(--ui-muted)]",
          context.variant === "minimal" && "hover:bg-[var(--ui-muted)]",
          context.variant === "cards" &&
            "block rounded-[var(--ui-radius-md)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4",
          className,
        )}
        {...props}
      />
    );
  },
);
TableRow.displayName = "TableRow";

export interface TableHeadProps extends ThHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
}

export const TableHead = forwardRef<HTMLTableCellElement, TableHeadProps>(
  ({ className, numeric = false, scope = "col", ...props }, ref) => {
    const context = useContext(TableContext);

    return (
      <th
        ref={ref}
        scope={scope}
        data-slot="table-head"
        data-numeric={numeric ? "true" : undefined}
        className={cn(
          "align-middle font-semibold text-[var(--ui-foreground)]",
          context.size === "sm" ? "px-2 py-2" : "px-3 py-2.5",
          context.variant === "minimal" && "px-0",
          numeric && "whitespace-nowrap text-right tabular-nums",
          context.variant === "cards" &&
            "block border-0 p-0 text-base font-semibold leading-tight",
          context.variant === "cards" && numeric && "text-left",
          className,
        )}
        {...props}
      />
    );
  },
);
TableHead.displayName = "TableHead";

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
  /** Printed above the value in the `cards` variant. Match the column heading. */
  cellLabel?: string;
}

export const TableCell = forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, numeric = false, cellLabel, children, ...props }, ref) => {
    const context = useContext(TableContext);

    return (
      <td
        ref={ref}
        data-slot="table-cell"
        data-label={cellLabel}
        data-numeric={numeric ? "true" : undefined}
        className={cn(
          "align-middle text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
          context.size === "sm" ? "px-2 py-2" : "px-3 py-2.5",
          context.variant === "minimal" && "px-0",
          numeric && "whitespace-nowrap text-right tabular-nums",
          context.variant === "cards" && "block border-0 p-0 text-sm",
          context.variant === "cards" && numeric && "text-left",
          className,
        )}
        {...props}
      >
        {context.variant === "cards" && cellLabel ? (
          <span
            data-slot="table-cell-label"
            className="mb-0.5 block text-[var(--ui-font-size-xs)] font-medium text-[var(--ui-muted-foreground)]"
          >
            {cellLabel}
          </span>
        ) : null}
        {children}
      </td>
    );
  },
);
TableCell.displayName = "TableCell";

export interface TableCaptionProps extends HTMLAttributes<HTMLTableCaptionElement> {}

export const TableCaption = forwardRef<HTMLTableCaptionElement, TableCaptionProps>(
  ({ className, ...props }, ref) => (
    <caption
      ref={ref}
      data-slot="table-caption"
      className={cn(
        "caption-top px-3 pb-2 text-left text-[var(--ui-font-size-sm)] font-medium text-[var(--ui-muted-foreground)]",
        className,
      )}
      {...props}
    />
  ),
);
TableCaption.displayName = "TableCaption";

export { tableVariants };
