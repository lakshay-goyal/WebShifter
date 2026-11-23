import { buttonVariants, cn, type ButtonSize, type ButtonVariant } from "@agency/components";
import { createElement, useId, type ReactNode } from "react";

import { ButtonLink } from "~/components/ui";

export type SectionAlign = "start" | "center" | "end";
export type SectionHeadingTag = "h1" | "h2" | "h3" | "h4";

export interface SectionAction {
  label: ReactNode;
  /** Internal path or absolute URL. */
  to: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  external?: boolean;
}

export interface SectionIntroProps {
  id?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  align?: SectionAlign;
  titleAs?: SectionHeadingTag;
  className?: string;
}

function normalizeVariant(variant: ButtonVariant | undefined) {
  if (variant === "default") return "primary" as const;
  if (variant === "destructive") return "danger" as const;
  return variant ?? "outline";
}

function normalizeSize(size: ButtonSize | undefined) {
  if (size === "small") return "sm" as const;
  if (size === "medium") return "md" as const;
  if (size === "large") return "lg" as const;
  return size ?? "md";
}

export function SectionActionLink({ action }: { action: SectionAction }) {
  const variant = normalizeVariant(action.variant);
  const size = normalizeSize(action.size);

  if (action.external) {
    return (
      <a
        href={action.to}
        className={cn(buttonVariants({ variant, size }))}
        target="_blank"
        rel="noreferrer"
      >
        {action.label}
      </a>
    );
  }

  return (
    <ButtonLink to={action.to} variant={variant} size={size}>
      {action.label as never}
    </ButtonLink>
  );
}

const ALIGN_CLASS: Record<SectionAlign, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
};

const ACTION_ALIGN_CLASS: Record<SectionAlign, string> = {
  start: "sm:items-end",
  center: "sm:items-center sm:justify-center",
  end: "sm:items-end sm:justify-end",
};

/**
 * Shared section header. Every section accepts the same intro shape so an
 * agent can tune eyebrow/title/description/action without touching layouts.
 */
export function SectionIntro({
  id,
  eyebrow,
  title,
  description,
  action,
  align = "start",
  titleAs = "h2",
  className,
}: SectionIntroProps) {
  const generatedId = useId();
  const headingId = id ?? generatedId;

  return (
    <div
      className={cn(
        "mb-6 grid gap-4 sm:mb-8",
        action ? "sm:grid-cols-[minmax(0,1fr)_auto]" : "sm:grid-cols-1",
        ACTION_ALIGN_CLASS[align],
        ALIGN_CLASS[align],
        className,
      )}
    >
      <div className={cn("min-w-0", align === "center" && "mx-auto max-w-2xl")}>
        {eyebrow ? (
          <p className="type-overline text-on-surface-secondary mb-2">{eyebrow}</p>
        ) : null}
        {createElement(
          titleAs,
          {
            id: headingId,
            className: "type-heading-xl text-on-surface m-0 text-balance",
          },
          title,
        )}
        {description ? (
          <p className="type-body text-on-surface-secondary mt-3 max-w-prose text-pretty">
            {description}
          </p>
        ) : null}
      </div>
      {action ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <SectionActionLink action={action} />
        </div>
      ) : null}
    </div>
  );
}

export function useSectionHeadingId(providedId?: string): string {
  const generated = useId();
  return providedId ?? generated;
}
