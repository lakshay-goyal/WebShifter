import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../content";
import { cn } from "../lib/cn";

const faqVariants = cva("min-w-0", {
  variants: {
    variant: {
      split: "",
      stacked: "",
    },
  },
  defaultVariants: { variant: "split" },
});

export type FaqVariant = NonNullable<VariantProps<typeof faqVariants>["variant"]>;

export interface FaqItem {
  question: ReactNode;
  answer: ReactNode;
  /** Stable value for controlled accordion state. */
  value?: string;
  defaultOpen?: boolean;
}

export interface FaqProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: FaqVariant;
  eyebrow?: ReactNode;
  heading?: ReactNode;
  description?: ReactNode;
  /** Real support destination; omit when no support route exists. */
  supportAction?: ReactNode;
  items: readonly FaqItem[];
  /** Accessible name for the disclosure group. */
  label?: string;
  allowMultiple?: boolean;
}

export const Faq = forwardRef<HTMLElement, FaqProps>(
  (
    {
      className,
      variant = "split",
      eyebrow,
      heading,
      description,
      supportAction,
      items,
      label = "Frequently asked questions",
      allowMultiple = true,
      ...props
    },
    ref,
  ) => {
    const defaultOpen = items
      .filter((item) => item.defaultOpen)
      .map((item, index) => item.value ?? `faq-${index}`);

    return (
      <section
        ref={ref}
        data-slot="faq"
        data-variant={variant}
        className={cn(faqVariants({ variant }), className)}
        {...props}
      >
        <div
          data-slot="faq-layout"
          className={cn(
            "grid min-w-0 gap-6",
            variant === "split" && "md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:items-start md:gap-8",
          )}
        >
          <div data-slot="faq-intro" className="grid min-w-0 justify-items-start gap-3">
            {eyebrow !== undefined ? (
              <p
                data-slot="faq-eyebrow"
                className="m-0 text-[var(--ui-font-size-sm)] uppercase tracking-[0.08em] text-[var(--ui-muted-foreground)]"
              >
                {eyebrow}
              </p>
            ) : null}
            {heading !== undefined ? (
              <h2
                data-slot="faq-title"
                className="m-0 text-[clamp(1.5rem,2.6vw,1.75rem)] font-semibold leading-[1.15] tracking-[-0.01em]"
              >
                {heading}
              </h2>
            ) : null}
            {description !== undefined ? (
              <p
                data-slot="faq-description"
                className="m-0 max-w-[36rem] text-[var(--ui-muted-foreground)]"
              >
                {description}
              </p>
            ) : null}
            {supportAction !== undefined ? (
              <div data-slot="faq-action">{supportAction}</div>
            ) : null}
          </div>

          <Accordion
            data-slot="faq-accordion"
            variant="boxed"
            aria-label={label}
            allowMultiple={allowMultiple}
            defaultOpen={defaultOpen.length > 0 ? defaultOpen : undefined}
            className="min-w-0"
          >
            {items.map((item, index) => {
              const value = item.value ?? `faq-${index}`;
              return (
                <AccordionItem key={value} value={value}>
                  <AccordionTrigger>{item.question}</AccordionTrigger>
                  <AccordionContent>{item.answer}</AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>
      </section>
    );
  },
);
Faq.displayName = "Faq";

export { faqVariants };
