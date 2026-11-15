import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

const marqueeVariants = cva("relative min-w-0", {
  variants: {
    mode: {
      static: "",
      scroll: "",
      motion: "",
    },
    tone: {
      surface: "bg-[var(--ui-background)] text-[var(--ui-foreground)]",
      muted: "bg-[var(--ui-muted)] text-[var(--ui-foreground)]",
      brand:
        "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] [--ui-ring:var(--ui-primary-foreground)]",
    },
  },
  defaultVariants: { mode: "static", tone: "muted" },
});

export type MarqueeMode = NonNullable<VariantProps<typeof marqueeVariants>["mode"]>;
export type MarqueeTone = NonNullable<VariantProps<typeof marqueeVariants>["tone"]>;

export interface MarqueeItem {
  id?: string;
  content: ReactNode;
}

export interface MarqueeProps
  extends Omit<HTMLAttributes<HTMLElement>, "onChange" | "defaultValue"> {
  /** Static by default; automatic movement only occurs when explicitly set to motion. */
  mode?: MarqueeMode;
  items: readonly MarqueeItem[];
  tone?: MarqueeTone;
  /** Accessible group name; repeated visual copies are hidden from assistive technology. */
  label?: string;
  /** Approximate loop duration in seconds for motion mode. */
  duration?: number;
  paused?: boolean;
  defaultPaused?: boolean;
  onPausedChange?: (paused: boolean) => void;
  pauseLabel?: string;
  resumeLabel?: string;
}

interface MarqueeListProps {
  items: readonly MarqueeItem[];
  className?: string;
  hiddenCopy?: boolean;
}

function MarqueeList({ items, className, hiddenCopy = false }: MarqueeListProps) {
  return (
    <ul
      aria-hidden={hiddenCopy || undefined}
      // Prevent links in the visual repeat from receiving focus.
      inert={hiddenCopy || undefined}
      data-slot={hiddenCopy ? "marquee-repeat" : "marquee-list"}
      className={cn(
        "m-0 flex shrink-0 list-none items-center gap-[var(--ui-marquee-gap,2rem)] p-0 pr-[var(--ui-marquee-gap,2rem)]",
        className,
      )}
    >
      {items.map((item, index) => (
        <li
          key={item.id ?? index}
          data-slot="marquee-item"
          className="flex shrink-0 items-center gap-[var(--ui-marquee-item-gap,0.5rem)] whitespace-nowrap text-[length:var(--ui-marquee-font-size,var(--ui-font-size-sm))] font-medium [font-family:var(--ui-marquee-font,var(--ui-font-heading))]"
        >
          {item.content}
        </li>
      ))}
    </ul>
  );
}

export const Marquee = forwardRef<HTMLElement, MarqueeProps>(
  (
    {
      className,
      mode = "static",
      items,
      tone = "muted",
      label = "Highlights",
      duration = 30,
      paused: pausedProp,
      defaultPaused = false,
      onPausedChange,
      pauseLabel = "Pause animation",
      resumeLabel = "Resume animation",
      style,
      ...props
    },
    ref,
  ) => {
    const trackId = useId();
    const [paused, setPaused] = useControllableState<boolean>({
      prop: pausedProp,
      defaultProp: defaultPaused,
      onChange: onPausedChange,
    });
    const isMoving = mode === "motion" && items.length > 1;
    const state = isMoving ? (paused ? "paused" : "running") : "static";
    const resolvedDuration = Number.isFinite(duration) ? Math.max(1, duration) : 30;
    const resolvedStyle = {
      "--ui-marquee-duration": `${resolvedDuration}s`,
      ...style,
    } as CSSProperties;

    return (
      <section
        ref={ref}
        data-slot="marquee"
        data-mode={mode}
        data-variant={mode}
        data-tone={tone}
        data-state={state}
        aria-label={label}
        className={cn(marqueeVariants({ mode, tone }), className)}
        style={resolvedStyle}
        {...props}
      >
        {mode === "motion" ? (
          <style>{"@keyframes ui-marquee{to{transform:translate3d(-50%,0,0)}}"}</style>
        ) : null}

        <div
          data-slot="marquee-layout"
          className={cn("flex min-w-0 items-center", isMoving && "gap-2")}
        >
          <div
            data-slot="marquee-viewport"
            className={cn(
              "min-w-0 flex-1 py-[var(--ui-marquee-block-padding,0.875rem)]",
              mode === "static" && "px-[var(--ui-marquee-inline-padding,1rem)]",
              mode === "scroll" &&
                "overflow-x-auto overscroll-x-contain px-[var(--ui-marquee-inline-padding,1rem)] [scrollbar-width:thin]",
              mode === "motion" && "overflow-hidden motion-reduce:overflow-x-auto",
            )}
          >
            {items.length === 0 ? null : isMoving ? (
              <div
                id={trackId}
                data-slot="marquee-track"
                data-state={state}
                className={cn(
                  "flex w-max items-center",
                  "motion-safe:animate-[ui-marquee_var(--ui-marquee-duration,30s)_linear_infinite]",
                  paused && "[animation-play-state:paused]",
                  "motion-reduce:w-full motion-reduce:animate-none",
                )}
              >
                <MarqueeList
                  items={items}
                  className="motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:pr-0 motion-reduce:[&>li]:whitespace-normal motion-reduce:[&>li]:[overflow-wrap:anywhere]"
                />
                <MarqueeList
                  items={items}
                  hiddenCopy
                  className="motion-reduce:hidden"
                />
              </div>
            ) : (
              <MarqueeList
                items={items}
                className={cn(
                  "pr-0",
                  mode === "static"
                    ? "flex-wrap justify-center [&>li]:whitespace-normal [&>li]:[overflow-wrap:anywhere]"
                    : "w-max [scroll-snap-type:x_mandatory] [&>li]:snap-start",
                )}
              />
            )}
          </div>

          {isMoving ? (
            <button
              type="button"
              data-slot="marquee-toggle"
              data-state={state}
              aria-controls={trackId}
              aria-pressed={paused}
              aria-label={paused ? resumeLabel : pauseLabel}
              onClick={() => setPaused((current) => !current)}
              className="mr-2 inline-flex min-h-11 shrink-0 items-center justify-center rounded-[var(--ui-marquee-control-radius,var(--ui-radius-button))] border border-[var(--ui-marquee-control-border,var(--ui-border))] bg-[var(--ui-marquee-control-background,var(--ui-background))] px-3 py-2 text-[var(--ui-marquee-control-foreground,var(--ui-foreground))] text-[var(--ui-font-size-xs)] font-semibold ui-focus-ring motion-reduce:hidden"
            >
              <span aria-hidden="true" className="whitespace-nowrap">
                {paused ? resumeLabel : pauseLabel}
              </span>
            </button>
          ) : null}
        </div>
      </section>
    );
  },
);
Marquee.displayName = "Marquee";

export { marqueeVariants };
