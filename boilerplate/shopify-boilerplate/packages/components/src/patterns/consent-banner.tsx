import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Button, Link } from "../actions";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

const consentBannerVariants = cva(
  "ui-animate-in text-[var(--ui-card-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        bottom:
          "fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ui-border)] bg-[var(--ui-card)] px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--ui-shadow-lg)]",
        top: "fixed inset-x-0 top-0 z-50 border-b border-[var(--ui-border)] bg-[var(--ui-card)] px-4 py-4 shadow-[var(--ui-shadow-lg)]",
        inline:
          "border-y border-[var(--ui-border)] bg-[var(--ui-muted)] px-4 py-4 text-[var(--ui-foreground)]",
        card: "rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4 shadow-[var(--ui-shadow-md)]",
      },
    },
    defaultVariants: { variant: "bottom" },
  },
);

export type ConsentBannerVariant = NonNullable<
  VariantProps<typeof consentBannerVariants>["variant"]
>;

export interface ConsentBannerProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "onChange">,
    VariantProps<typeof consentBannerVariants> {
  title: ReactNode;
  description: ReactNode;
  acceptLabel?: string;
  rejectLabel?: string;
  manageLabel?: string;
  /** Real consent-manager callback. The pattern itself stores nothing. */
  onAccept: () => void;
  onReject: () => void;
  /** Optional hook for an external preference dialog. */
  onManage?: () => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Real policy destination. Omit when no policy page exists. */
  policyHref?: string;
  policyLabel?: ReactNode;
  /** Inline preference controls; manage toggles this slot. */
  managePanel?: ReactNode;
  /** Close after a choice is made. Callers can keep the banner for confirmation. */
  closeOnChoice?: boolean;
}

export const ConsentBanner = forwardRef<HTMLDivElement, ConsentBannerProps>(
  (
    {
      className,
      variant = "bottom",
      title,
      description,
      acceptLabel = "Accept",
      rejectLabel = "Reject",
      manageLabel = "Manage preferences",
      onAccept,
      onReject,
      onManage,
      open,
      defaultOpen = true,
      onOpenChange,
      policyHref,
      policyLabel = "Privacy policy",
      managePanel,
      closeOnChoice = true,
      ...props
    },
    ref,
  ) => {
    const titleId = useId();
    const descriptionId = useId();
    const panelId = useId();
    const [isOpen, setOpen] = useControllableState<boolean>({
      prop: open,
      defaultProp: defaultOpen,
      onChange: onOpenChange,
    });
    const [manageOpen, setManageOpen] = useState(false);

    if (!isOpen) return null;

    const resolvedVariant = variant ?? "bottom";
    const hasManagePanel = hasContent(managePanel);
    const canManage = hasManagePanel || onManage !== undefined;

    const choose = (handler: () => void) => {
      handler();
      if (closeOnChoice) {
        setManageOpen(false);
        setOpen(false);
      }
    };

    const handleManage = () => {
      if (hasManagePanel) {
        setManageOpen((previous) => !previous);
        return;
      }
      onManage?.();
    };

    return (
      <div
        ref={ref}
        role="region"
        aria-labelledby={titleId}
        aria-describedby={hasContent(description) ? descriptionId : undefined}
        data-slot="consent-banner"
        data-variant={resolvedVariant}
        data-state="open"
        className={cn(consentBannerVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        <div
          data-slot="consent-banner-inner"
          className="mx-auto flex w-full max-w-[var(--ui-container-max)] flex-col gap-4 md:flex-row md:items-start md:justify-between"
        >
          <div data-slot="consent-banner-copy" className="min-w-0">
            <h2
              id={titleId}
              data-slot="consent-banner-title"
              className="m-0 text-[var(--ui-font-size-lg)] font-semibold leading-tight text-[var(--ui-foreground)]"
            >
              {title}
            </h2>

            {hasContent(description) ? (
              <p
                id={descriptionId}
                data-slot="consent-banner-description"
                className="m-0 mt-1 text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
              >
                {description}
              </p>
            ) : null}

            {hasContent(policyHref) ? (
              <div data-slot="consent-banner-policy" className="mt-2">
                <Link href={policyHref ?? ""} variant="inline" size="sm">
                  {policyLabel}
                </Link>
              </div>
            ) : null}

            {hasManagePanel && manageOpen ? (
              <div
                id={panelId}
                data-slot="consent-banner-manage-panel"
                className="mt-3 border-t border-[var(--ui-border)] pt-3"
              >
                {managePanel}
              </div>
            ) : null}
          </div>

          <div
            data-slot="consent-banner-actions"
            className="flex shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap md:justify-end"
          >
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full sm:w-auto"
              onClick={() => choose(onAccept)}
            >
              {acceptLabel}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full sm:w-auto"
              onClick={() => choose(onReject)}
            >
              {rejectLabel}
            </Button>
            {canManage ? (
              <Button
                type="button"
                variant="ghost"
                size="md"
                className="w-full sm:w-auto"
                aria-expanded={hasManagePanel ? manageOpen : undefined}
                aria-controls={hasManagePanel ? panelId : undefined}
                onClick={handleManage}
              >
                {manageLabel}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    );
  },
);
ConsentBanner.displayName = "ConsentBanner";
