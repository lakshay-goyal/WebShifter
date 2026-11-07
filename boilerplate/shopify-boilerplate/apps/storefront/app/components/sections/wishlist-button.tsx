import { Heart, cn } from "@agency/components";

import { useWishlist } from "~/lib/wishlist";

export interface WishlistButtonProps {
  handle: string;
  label?: string;
  removeLabel?: string;
  storageKey?: string;
  className?: string;
  /** Called after the local state changes; useful for analytics. */
  onToggle?: (wishlisted: boolean) => void;
}

/**
 * Accessible wishlist toggle backed by storage. It is intentionally local:
 * wire it to a customer account API when signed-in persistence is required.
 */
export function WishlistButton({
  handle,
  label = "Save to wishlist",
  removeLabel = "Remove from wishlist",
  storageKey,
  className,
  onToggle,
}: WishlistButtonProps) {
  const { hydrated, isWishlisted, toggle } = useWishlist({ key: storageKey });
  const active = hydrated && isWishlisted(handle);

  return (
    <button
      type="button"
      aria-label={active ? removeLabel : label}
      aria-pressed={active}
      disabled={!hydrated}
      onClick={() => {
        toggle(handle);
        onToggle?.(!active);
      }}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface/90 text-on-surface shadow-sm backdrop-blur ui-focus-ring motion-safe:transition-transform motion-safe:active:scale-90 disabled:opacity-50",
        active && "text-sale",
        className,
      )}
    >
      <Heart
        aria-hidden="true"
        className="size-5"
        fill={active ? "currentColor" : "none"}
      />
    </button>
  );
}
