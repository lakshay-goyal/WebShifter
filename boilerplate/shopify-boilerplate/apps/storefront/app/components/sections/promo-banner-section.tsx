import { X, cn } from "@agency/components";
import { useEffect, useState, type ReactNode } from "react";

export type PromoTone = "brand" | "contrast" | "surface" | "muted";

export interface PromoMessage {
  id?: string;
  content: ReactNode;
  href?: string;
  external?: boolean;
}

export interface PromoBannerSectionProps {
  messages: readonly PromoMessage[];
  tone?: PromoTone;
  dismissible?: boolean;
  /** Persist dismissal across visits. Omit to keep dismissal session-only. */
  storageKey?: string;
  ariaLabel?: string;
  className?: string;
}

const TONE_CLASS: Record<PromoTone, string> = {
  brand: "bg-interactive text-interactive-text",
  contrast: "bg-on-surface text-surface",
  surface: "bg-surface text-on-surface border-b border-border",
  muted: "bg-surface-secondary text-on-surface",
};

export function PromoBannerSection({
  messages,
  tone = "contrast",
  dismissible = false,
  storageKey,
  ariaLabel = "Announcement",
  className,
}: PromoBannerSectionProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!dismissible || !storageKey || typeof window === "undefined") return;
    try {
      setDismissed(window.localStorage.getItem(storageKey) === "1");
    } catch {
      // Storage can be blocked; the banner still renders.
    }
  }, [dismissible, storageKey]);

  if (messages.length === 0) return null;
  if (dismissible && dismissed) return null;

  function dismiss() {
    setDismissed(true);
    if (!storageKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // Ignore blocked storage.
    }
  }

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      data-slot="promo-banner"
      className={cn("px-margin relative py-2.5 text-center text-sm", TONE_CLASS[tone], className)}
    >
      <ul role="list" className={dismissible ? "pe-8" : undefined}>
        {messages.map((message, index) => (
          <li key={message.id ?? index} className="wrap-anywhere">
            {message.href ? (
              <a
                href={message.href}
                className="underline-offset-4 hover:underline"
                {...(message.external ? { target: "_blank", rel: "noreferrer" } : {})}
              >
                {message.content}
              </a>
            ) : (
              message.content
            )}
          </li>
        ))}
      </ul>
      {dismissible ? (
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss announcement"
          className="absolute end-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded opacity-80 hover:opacity-100 ui-focus-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
