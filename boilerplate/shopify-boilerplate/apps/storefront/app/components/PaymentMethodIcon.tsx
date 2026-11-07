import { Badge } from "@agency/components";
import { useState } from "react";

import { getPaymentMethodIconUrl } from "~/lib/payment-icons";
import type { PaymentMethodLabel } from "~/lib/storefront-shop";

export function PaymentMethodIcon({ method }: { method: PaymentMethodLabel }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = getPaymentMethodIconUrl(method);

  if (!src || src === failedSrc) {
    return (
      <Badge
        variant="outline"
        tone="neutral"
        size="sm"
        shape="square"
        className="min-h-6 max-w-full px-2 text-xs"
      >
        {method}
      </Badge>
    );
  }

  return (
    <img
      src={src}
      alt={method}
      title={method}
      width={38}
      height={24}
      className="block h-6 w-[38px]"
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFailedSrc(src);
      }}
      onError={() => setFailedSrc(src)}
    />
  );
}
