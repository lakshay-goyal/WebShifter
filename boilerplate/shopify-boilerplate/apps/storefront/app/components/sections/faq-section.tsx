import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Container,
  Section,
  type SectionSpacing,
  type SectionTone,
} from "@agency/components";
import type { ReactNode } from "react";

import {
  SectionIntro,
  useSectionHeadingId,
  type SectionAction,
} from "./section-intro";

export interface FaqItem {
  id?: string;
  question: ReactNode;
  answer: ReactNode;
}

export interface FaqSectionProps {
  id?: string;
  items: readonly FaqItem[];
  heading: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  variant?: "divided" | "boxed" | "soft" | "plain";
  sign?: "default" | "chevron" | "plus";
  allowMultiple?: boolean;
  defaultOpen?: string | string[] | null;
  tone?: SectionTone;
  spacing?: SectionSpacing;
  className?: string;
}

export function FaqSection({
  id,
  items,
  heading,
  eyebrow,
  description,
  action,
  variant = "divided",
  sign = "chevron",
  allowMultiple = true,
  defaultOpen,
  tone = "transparent",
  spacing = "md",
  className,
}: FaqSectionProps) {
  const headingId = useSectionHeadingId(id ? `${id}-heading` : undefined);
  if (items.length === 0) return null;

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
          eyebrow={eyebrow}
          title={heading}
          description={description}
          action={action}
        />
        <Accordion variant={variant} sign={sign} allowMultiple={allowMultiple} defaultOpen={defaultOpen}>
          {items.map((item, index) => (
            <AccordionItem key={item.id ?? index} value={item.id ?? String(index)}>
              <AccordionTrigger>{item.question}</AccordionTrigger>
              <AccordionContent>{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Container>
    </Section>
  );
}
