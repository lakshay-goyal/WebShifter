import {
  Button,
  Container,
  Field,
  Section,
  Stack,
  TextInput,
  type SectionSpacing,
  type SectionTone,
} from "@agency/components";
import { useState, type FormEvent, type ReactNode } from "react";

import {
  SectionIntro,
  useSectionHeadingId,
  type SectionAction,
} from "./section-intro";

export interface NewsletterSectionProps {
  id?: string;
  heading: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  /** Real endpoint owned by the client. Omit to handle submission in `onSubmit`. */
  actionPath?: string;
  method?: "get" | "post";
  emailName?: string;
  emailLabel?: string;
  placeholder?: string;
  submitLabel?: ReactNode;
  hiddenFields?: Readonly<Record<string, string>>;
  privacyNote?: ReactNode;
  pending?: boolean;
  status?: { tone: "success" | "error"; message: ReactNode } | null;
  onSubmit?: (email: string, formData: FormData) => void | Promise<void>;
  tone?: SectionTone;
  spacing?: SectionSpacing;
  className?: string;
}

export function NewsletterSection({
  id,
  heading,
  eyebrow,
  description,
  action,
  actionPath,
  method = "post",
  emailName = "email",
  emailLabel = "Email address",
  placeholder = "you@example.com",
  submitLabel = "Subscribe",
  hiddenFields,
  privacyNote,
  pending = false,
  status,
  onSubmit,
  tone = "muted",
  spacing = "md",
  className,
}: NewsletterSectionProps) {
  const headingId = useSectionHeadingId(id ? `${id}-heading` : undefined);
  const [localStatus, setLocalStatus] = useState<NewsletterSectionProps["status"]>(null);
  const resolvedStatus = status ?? localStatus;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!onSubmit) return;
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get(emailName) ?? "");
    try {
      await onSubmit(email, formData);
      setLocalStatus({ tone: "success", message: "Thanks — you're on the list." });
      form.reset();
    } catch {
      setLocalStatus({
        tone: "error",
        message: "We couldn't subscribe you. Please try again.",
      });
    }
  }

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
          align="center"
          eyebrow={eyebrow}
          title={heading}
          description={description}
          action={action}
        />
        <form
          action={actionPath}
          method={actionPath ? method : undefined}
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-xl"
        >
          {hiddenFields
            ? Object.entries(hiddenFields).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))
            : null}
          <Stack gap="sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Field label={emailLabel} required>
                  <TextInput
                    type="email"
                    name={emailName}
                    autoComplete="email"
                    inputMode="email"
                    placeholder={placeholder}
                    required
                    disabled={pending}
                  />
                </Field>
              </div>
              <Button type="submit" size="md" disabled={pending} className="sm:shrink-0">
                {pending ? "Subscribing…" : submitLabel}
              </Button>
            </div>
            {privacyNote ? (
              <p className="text-on-surface-secondary text-xs">{privacyNote}</p>
            ) : null}
            {resolvedStatus ? (
              <p
                role={resolvedStatus.tone === "error" ? "alert" : "status"}
                className={
                  resolvedStatus.tone === "error"
                    ? "text-critical text-sm"
                    : "text-success text-sm"
                }
              >
                {resolvedStatus.message}
              </p>
            ) : null}
          </Stack>
        </form>
      </Container>
    </Section>
  );
}
