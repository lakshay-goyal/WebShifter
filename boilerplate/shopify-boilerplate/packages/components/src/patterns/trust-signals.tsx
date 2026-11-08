import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

const trustSignalsVariants = cva("min-w-0", {
  variants: {
    variant: {
      band: "grid gap-4 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-subtle)] p-5",
      plain: "grid gap-4",
    },
  },
  defaultVariants: { variant: "band" },
});

export type TrustSignalsVariant = NonNullable<
  VariantProps<typeof trustSignalsVariants>["variant"]
>;

export interface TrustSignal {
  /** Decorative icon; the title carries the meaning. */
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}

export interface TrustSignalsProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: TrustSignalsVariant;
  heading?: ReactNode;
  /** Real, verifiable service facts. Never fabricate a claim. */
  signals: readonly TrustSignal[];
}

export const TrustSignals = forwardRef<HTMLElement, TrustSignalsProps>(
  ({ className, variant = "band", heading, signals, ...props }, ref) => (
    <section
      ref={ref}
      data-slot="trust-signals"
      data-variant={variant}
      className={cn(trustSignalsVariants({ variant }), className)}
      {...props}
    >
      {heading !== undefined ? (
        <h2
          data-slot="trust-signals-title"
          className="m-0 text-[var(--ui-font-size-sm)] uppercase tracking-[0.08em] text-[var(--ui-muted-foreground)]"
        >
          {heading}
        </h2>
      ) : null}
      <ul
        data-slot="trust-signals-list"
        className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(12rem,100%),1fr))] gap-4 p-0"
      >
        {signals.map((signal, index) => (
          <li
            key={index}
            data-slot="trust-signal"
            className="flex min-w-0 items-start gap-3"
          >
            {signal.icon !== undefined ? (
              <span
                aria-hidden="true"
                data-slot="trust-signal-icon"
                className="mt-[0.15em] inline-flex size-5 shrink-0 items-center justify-center text-[var(--ui-primary)] [&_svg]:size-5"
              >
                {signal.icon}
              </span>
            ) : null}
            <div className="min-w-0">
              <p
                data-slot="trust-signal-title"
                className="m-0 font-semibold leading-tight"
              >
                {signal.title}
              </p>
              {signal.description !== undefined ? (
                <p
                  data-slot="trust-signal-copy"
                  className="m-0 text-[var(--ui-font-size-sm)] text-[var(--ui-muted-foreground)] [overflow-wrap:anywhere]"
                >
                  {signal.description}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  ),
);
TrustSignals.displayName = "TrustSignals";

export { trustSignalsVariants };
