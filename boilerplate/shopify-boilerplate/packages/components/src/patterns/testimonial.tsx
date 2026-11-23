import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { Link } from "../actions";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Card,
  getInitials,
} from "../content";
import { Rating } from "../commerce";
import { Grid, Section, Stack } from "../layouts";
import { cn } from "../lib/cn";

const testimonialVariants = cva("min-w-0", {
  variants: {
    variant: {
      quote: "",
      card: "",
      grid: "",
    },
  },
  defaultVariants: { variant: "card" },
});

export type TestimonialVariant = NonNullable<
  VariantProps<typeof testimonialVariants>["variant"]
>;
export type TestimonialColumns = 1 | 2 | 3;

export interface TestimonialAvatar {
  src: string;
  alt?: string;
}

export interface TestimonialSource {
  label: string;
  href?: string;
  external?: boolean;
}

export interface TestimonialItem {
  quote: ReactNode;
  /** Honest, supplied attribution; never synthesised. */
  name: string;
  role?: ReactNode;
  /** Structured image or a caller-rendered avatar. */
  avatar?: TestimonialAvatar | ReactNode;
  /** Display-only supplied score. */
  rating?: number;
  source?: TestimonialSource;
}

export interface TestimonialSectionProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: TestimonialVariant;
  items: readonly TestimonialItem[];
  heading?: ReactNode;
  description?: ReactNode;
  columns?: TestimonialColumns;
}

const QUOTE_SIZE: Record<TestimonialVariant, string> = {
  quote: "text-[clamp(1.25rem,2.2vw,1.75rem)] leading-relaxed",
  card: "text-[var(--ui-font-size-lg)] leading-relaxed",
  grid: "text-[var(--ui-font-size-md)] leading-relaxed",
};

function isAvatarImage(
  value: TestimonialAvatar | ReactNode,
): value is TestimonialAvatar {
  return typeof value === "object" && value !== null && "src" in value;
}

function renderAvatar(item: TestimonialItem): ReactNode {
  if (item.avatar === undefined || item.avatar === null) return null;

  if (isAvatarImage(item.avatar)) {
    return (
      <Avatar data-slot="testimonial-avatar" size="md" aria-hidden="true">
        <AvatarImage src={item.avatar.src} alt={item.avatar.alt ?? ""} />
        <AvatarFallback>{getInitials(item.name)}</AvatarFallback>
      </Avatar>
    );
  }

  return (
    <span data-slot="testimonial-avatar" className="shrink-0">
      {item.avatar}
    </span>
  );
}

export const TestimonialSection = forwardRef<
  HTMLElement,
  TestimonialSectionProps
>(
  (
    {
      className,
      variant = "card",
      items,
      heading,
      description,
      columns = 3,
      ...props
    },
    ref,
  ) => {
    if (items.length === 0) return null;

    const renderItem = (item: TestimonialItem, index: number) => {
      const figure = (
        <figure
          data-slot="testimonial-item"
          className="m-0 flex h-full min-w-0 flex-col gap-4"
        >
          <blockquote data-slot="testimonial-quote" className="m-0 min-w-0">
            <div
              className={cn(
                "[overflow-wrap:anywhere] text-[var(--ui-foreground)]",
                QUOTE_SIZE[variant],
              )}
            >
              {item.quote}
            </div>
          </blockquote>

          {item.rating !== undefined ? (
            <Rating
              data-slot="testimonial-rating"
              value={item.rating}
              readOnly
              size="sm"
            />
          ) : null}

          <figcaption
            data-slot="testimonial-attribution"
            className="mt-auto flex min-w-0 items-start gap-3 pt-2"
          >
            {renderAvatar(item)}
            <div className="flex min-w-0 flex-col gap-0.5">
              <span
                data-slot="testimonial-name"
                className="font-semibold text-[var(--ui-foreground)]"
              >
                {item.name}
              </span>
              {item.role !== undefined ? (
                <span className="text-sm text-[var(--ui-muted-foreground)]">
                  {item.role}
                </span>
              ) : null}
              {item.source !== undefined ? (
                <span
                  data-slot="testimonial-source"
                  className="text-sm text-[var(--ui-muted-foreground)]"
                >
                  {item.source.href !== undefined ? (
                    <Link
                      href={item.source.href}
                      variant="subtle"
                      size="sm"
                      external={item.source.external}
                    >
                      {item.source.label}
                    </Link>
                  ) : (
                    <cite className="not-italic">{item.source.label}</cite>
                  )}
                </span>
              ) : null}
            </div>
          </figcaption>
        </figure>
      );

      if (variant === "card") {
        return (
          <Card
            key={`${item.name}-${index}`}
            variant="raised"
            padding="lg"
            className="h-full min-w-0"
          >
            {figure}
          </Card>
        );
      }

      if (variant === "grid") {
        return (
          <Card
            key={`${item.name}-${index}`}
            variant="bordered"
            padding="md"
            className="h-full min-w-0"
          >
            {figure}
          </Card>
        );
      }

      return (
        <div
          key={`${item.name}-${index}`}
          data-slot="testimonial-entry"
          className="max-w-3xl min-w-0"
        >
          {figure}
        </div>
      );
    };

    const content =
      variant === "quote" ? (
        <Stack gap="xl">{items.map(renderItem)}</Stack>
      ) : (
        <Grid columns={columns} gap="lg">
          {items.map(renderItem)}
        </Grid>
      );

    return (
      <Section
        ref={ref}
        data-slot="testimonial"
        data-variant={variant}
        container="wide"
        spacing="lg"
        heading={heading}
        description={description}
        className={cn(testimonialVariants({ variant }), className)}
        {...props}
      >
        {content}
      </Section>
    );
  },
);
TestimonialSection.displayName = "TestimonialSection";

export { testimonialVariants };
