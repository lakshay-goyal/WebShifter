import { formatMoney, getFreeShippingProgress } from "@agency/commerce-core";
import { cn } from "@agency/components";
import type { ReactNode } from "react";

import type { Money } from "~/lib/money";

export interface FreeShippingProgressProps {
  subtotal: Money;
  threshold: Money;
  qualifiedLabel?: ReactNode;
  remainingLabel?: (remaining: string) => ReactNode;
  label?: ReactNode;
  locale?: string | readonly string[];
  className?: string;
}

/**
 * Honest cart progress toward a caller-owned free-shipping threshold. It never
 * assumes a threshold, currency or promotion.
 */
export function FreeShippingProgress({
  subtotal,
  threshold,
  qualifiedLabel = "You've unlocked free shipping.",
  remainingLabel = (remaining) => `Add ${remaining} more for free shipping.`,
  label,
  locale,
  className,
}: FreeShippingProgressProps) {
  const progress = getFreeShippingProgress(subtotal, threshold);
  const remaining = progress.remaining
    ? formatMoney(progress.remaining, { locale: locale ?? "en-US" })
    : null;

  return (
    <div data-slot="free-shipping-progress" className={cn("flex flex-col gap-2", className)}>
      {label ? <p className="text-on-surface text-xs font-medium">{label}</p> : null}
      <p className="text-on-surface-secondary text-xs" aria-live="polite">
        {progress.qualified || !remaining ? qualifiedLabel : remainingLabel(remaining)}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress.percentage)}
        aria-valuetext={
          progress.qualified || !remaining
            ? "Free shipping unlocked"
            : `${Math.round(progress.percentage)}% of the way to free shipping`
        }
        className="bg-surface-secondary h-1.5 w-full overflow-hidden rounded-full"
      >
        <div
          className="bg-interactive h-full rounded-full motion-safe:transition-[width] motion-safe:duration-300"
          style={{ width: `${progress.percentage}%` }}
        />
      </div>
    </div>
  );
}
