import { cva, type VariantProps } from "class-variance-authority";
import {
  createContext,
  forwardRef,
  useContext,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";
import { Check } from "../icons";
import { cn } from "../lib/cn";

const listVariants = cva("m-0 min-w-0 list-none p-0 text-[var(--ui-font-size-sm)]", {
  variants: {
    variant: {
      divided: "divide-y divide-[var(--ui-border)]",
      striped: "overflow-hidden rounded-[var(--ui-radius-md)] [&>*:nth-child(odd)]:bg-[var(--ui-muted)]",
      compact: "space-y-1",
      inline: "space-y-1",
      specs: "border-y border-[var(--ui-border)]",
      check: "space-y-2",
    },
  },
  defaultVariants: { variant: "divided" },
});

type ListVariant = NonNullable<VariantProps<typeof listVariants>["variant"]>;
type ListRoot = "ul" | "dl";

interface ListContextValue {
  as: ListRoot;
  variant: ListVariant;
  benefitList: boolean;
}

const ListContext = createContext<ListContextValue>({
  as: "dl",
  variant: "divided",
  benefitList: false,
});

export interface ListProps
  extends Omit<HTMLAttributes<HTMLElement>, "children">,
    VariantProps<typeof listVariants> {
  as?: ListRoot;
  /** Renders a ul/li benefit list with a decorative check icon per row. */
  benefitList?: boolean;
  children?: ReactNode;
}

export const List = forwardRef<HTMLElement, ListProps>(
  ({ className, as = "dl", variant, benefitList = false, children, ...props }, ref) => {
    const resolvedAs: ListRoot = benefitList ? "ul" : as;
    const resolvedVariant: ListVariant = benefitList ? "check" : variant ?? "divided";
    const contextValue: ListContextValue = {
      as: resolvedAs,
      variant: resolvedVariant,
      benefitList,
    };
    const classes = cn(listVariants({ variant: resolvedVariant }), className);

    if (resolvedAs === "ul") {
      return (
        <ListContext.Provider value={contextValue}>
          <ul
            ref={ref as unknown as Ref<HTMLUListElement>}
            data-slot="list"
            data-variant={resolvedVariant}
            data-as="ul"
            data-benefit-list={benefitList ? "true" : undefined}
            className={classes}
            {...props}
          >
            {children}
          </ul>
        </ListContext.Provider>
      );
    }

    return (
      <ListContext.Provider value={contextValue}>
        <dl
          ref={ref as unknown as Ref<HTMLDListElement>}
          data-slot="list"
          data-variant={resolvedVariant}
          data-as="dl"
          className={classes}
          {...props}
        >
          {children}
        </dl>
      </ListContext.Provider>
    );
  },
);
List.displayName = "List";

export interface ListItemProps extends HTMLAttributes<HTMLElement> {}

export const ListItem = forwardRef<HTMLElement, ListItemProps>(
  ({ className, children, ...props }, ref) => {
    const context = useContext(ListContext);
    const rowClasses = cn(
      "min-w-0",
      context.as === "ul"
        ? "flex items-start gap-2 py-1"
        : "flex flex-wrap items-baseline gap-x-3 gap-y-1",
      context.as === "dl" && context.variant === "divided" && "py-2",
      context.as === "dl" && context.variant === "striped" && "px-3 py-2",
      context.as === "dl" && context.variant === "compact" && "py-1",
      context.as === "dl" && context.variant === "inline" && "py-0.5",
      context.as === "dl" &&
        context.variant === "specs" &&
        "grid grid-cols-[minmax(6rem,10rem)_minmax(0,1fr)] gap-x-4 border-b border-[var(--ui-border)] py-2 last:border-b-0",
      context.as === "dl" && context.variant === "check" && "items-start gap-2",
      className,
    );

    const tick =
      context.as === "ul" && context.variant === "check" ? (
        <Check
          aria-hidden="true"
          data-slot="list-check"
          className="mt-0.5 size-4 shrink-0 text-[var(--ui-success)]"
        />
      ) : null;

    if (context.as === "ul") {
      return (
        <li
          ref={ref as unknown as Ref<HTMLLIElement>}
          data-slot="list-item"
          className={rowClasses}
          {...props}
        >
          {tick}
          <span className="min-w-0 break-words [overflow-wrap:anywhere]">{children}</span>
        </li>
      );
    }

    return (
      <div
        ref={ref as unknown as Ref<HTMLDivElement>}
        data-slot="list-item"
        className={rowClasses}
        {...props}
      >
        {tick}
        {children}
      </div>
    );
  },
);
ListItem.displayName = "ListItem";

export interface ListTermProps extends HTMLAttributes<HTMLElement> {}

export const ListTerm = forwardRef<HTMLElement, ListTermProps>(
  ({ className, children, ...props }, ref) => {
    const context = useContext(ListContext);
    const showCheck = context.as === "dl" && context.variant === "check";
    const classes = cn(
      "font-semibold text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
      context.variant === "specs" && "text-[var(--ui-muted-foreground)]",
      showCheck && "flex items-start gap-2",
      className,
    );

    if (context.as === "ul") {
      return (
        <span
          ref={ref}
          data-slot="list-term"
          className={classes}
          {...props}
        >
          {children}
        </span>
      );
    }

    return (
      <dt ref={ref} data-slot="list-term" className={classes} {...props}>
        {showCheck ? (
          <Check
            aria-hidden="true"
            data-slot="list-check"
            className="mt-0.5 size-4 shrink-0 text-[var(--ui-success)]"
          />
        ) : null}
        <span className="min-w-0">{children}</span>
      </dt>
    );
  },
);
ListTerm.displayName = "ListTerm";

export interface ListDescriptionProps extends HTMLAttributes<HTMLElement> {}

export const ListDescription = forwardRef<HTMLElement, ListDescriptionProps>(
  ({ className, children, ...props }, ref) => {
    const context = useContext(ListContext);
    const classes = cn(
      "m-0 min-w-0 flex-1 break-words text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
      className,
    );

    if (context.as === "ul") {
      return (
        <span
          ref={ref}
          data-slot="list-description"
          className={classes}
          {...props}
        >
          {children}
        </span>
      );
    }

    return (
      <dd ref={ref} data-slot="list-description" className={classes} {...props}>
        {children}
      </dd>
    );
  },
);
ListDescription.displayName = "ListDescription";

export { listVariants };
