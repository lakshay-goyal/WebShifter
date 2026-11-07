import {
  Container,
  FeatureGrid,
  Section,
  TestimonialSection,
  type FeatureGridProps,
  type SectionSpacing,
  type SectionTone,
  type TestimonialSectionProps,
} from "@agency/components";
import type { ReactNode } from "react";

import {
  SectionIntro,
  useSectionHeadingId,
  type SectionAction,
} from "./section-intro";

/** Value proposition / benefits strip backed by the shared FeatureGrid. */
export function ValuePropsSection(props: FeatureGridProps) {
  return <FeatureGrid {...props} />;
}

/** Testimonial wall backed by the shared TestimonialSection. */
export function TestimonialsSection(props: TestimonialSectionProps) {
  return <TestimonialSection {...props} />;
}

export interface RichTextSectionProps {
  id?: string;
  heading: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  /** Trusted CMS HTML when supplied; `children` wins when both are present. */
  html?: string;
  children?: ReactNode;
  tone?: SectionTone;
  spacing?: SectionSpacing;
  align?: "start" | "center";
  className?: string;
}

export function RichTextSection({
  id,
  heading,
  eyebrow,
  description,
  action,
  html,
  children,
  tone = "transparent",
  spacing = "md",
  align = "start",
  className,
}: RichTextSectionProps) {
  const headingId = useSectionHeadingId(id ? `${id}-heading` : undefined);

  return (
    <Section
      id={id}
      spacing={spacing}
      tone={tone}
      container="none"
      aria-labelledby={headingId}
      className={className}
    >
      <Container max="content" gutter="md">
        <SectionIntro
          id={headingId}
          align={align}
          eyebrow={eyebrow}
          title={heading}
          description={description}
          action={action}
        />
        <div className="richtext type-body text-on-surface-secondary">
          {children ?? (html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : null)}
        </div>
      </Container>
    </Section>
  );
}

export type { TestimonialSectionProps };
