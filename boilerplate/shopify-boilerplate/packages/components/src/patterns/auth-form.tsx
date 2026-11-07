import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type FormEventHandler,
  type FormHTMLAttributes,
  type ReactNode,
} from "react";
import { Button, Link } from "../actions";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Divider,
} from "../content";
import { Alert } from "../feedback";
import { Field, TextInput } from "../forms";
import { cn } from "../lib/cn";

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

const authFormVariants = cva("w-full min-w-0", {
  variants: {
    variant: {
      "sign-in": "",
      "sign-up": "",
      reset: "",
    },
  },
  defaultVariants: { variant: "sign-in" },
});

export type AuthFormVariant = NonNullable<
  VariantProps<typeof authFormVariants>["variant"]
>;

export type AuthFormFieldType = "email" | "password" | "text" | "tel";

export interface AuthFormField {
  /** Form control name submitted to the authentication flow. */
  name: string;
  label: ReactNode;
  type?: AuthFormFieldType;
  /** Override only when the provider requires a more specific token. */
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  description?: ReactNode;
  error?: ReactNode;
  defaultValue?: string;
}

const defaultFields: Record<AuthFormVariant, readonly AuthFormField[]> = {
  "sign-in": [
    { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
    {
      name: "password",
      label: "Password",
      type: "password",
      autoComplete: "current-password",
      required: true,
    },
  ],
  "sign-up": [
    { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
    {
      name: "password",
      label: "Password",
      type: "password",
      autoComplete: "new-password",
      required: true,
    },
  ],
  reset: [
    { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
  ],
};

const defaultSubmitLabels: Record<AuthFormVariant, string> = {
  "sign-in": "Sign in",
  "sign-up": "Create account",
  reset: "Send reset link",
};

const defaultRecoveryLabels: Record<AuthFormVariant, string> = {
  "sign-in": "Forgot your password?",
  "sign-up": "Already have an account? Sign in",
  reset: "Back to sign in",
};

function resolveAutoComplete(
  field: AuthFormField,
  variant: AuthFormVariant,
): string | undefined {
  if (field.autoComplete !== undefined) return field.autoComplete;
  if (field.type === "email" || field.name === "email") return "email";
  if (field.type === "password") {
    return variant === "sign-in" ? "current-password" : "new-password";
  }
  if (field.name === "username") return "username";
  return undefined;
}

export interface AuthFormProps
  extends Omit<FormHTMLAttributes<HTMLFormElement>, "title">,
    VariantProps<typeof authFormVariants> {
  title: ReactNode;
  description?: ReactNode;
  /** Replace the neutral default fields when the provider needs different ones. */
  fields?: readonly AuthFormField[];
  submitLabel?: ReactNode;
  pendingLabel?: string;
  pending?: boolean;
  /** Provider-supplied form-level error. Rendered inline and announced once. */
  error?: ReactNode;
  success?: ReactNode;
  /** Real recovery destination. The link is omitted when this is absent. */
  recoveryHref?: string;
  recoveryLabel?: ReactNode;
  /** Real provider controls only; the pattern never claims a provider exists. */
  sso?: ReactNode;
  passkey?: ReactNode;
  footer?: ReactNode;
  headingAs?: "h1" | "h2" | "h3";
  /** Caller-owned credentials submission. The component never authenticates. */
  onSubmit: FormEventHandler<HTMLFormElement>;
}

export const AuthForm = forwardRef<HTMLFormElement, AuthFormProps>(
  (
    {
      className,
      variant = "sign-in",
      title,
      description,
      fields,
      submitLabel,
      pendingLabel = "Submitting",
      pending = false,
      error,
      success,
      recoveryHref,
      recoveryLabel,
      sso,
      passkey,
      footer,
      headingAs = "h2",
      onSubmit,
      ...props
    },
    ref,
  ) => {
    const formId = useId();
    const titleId = `${formId}-title`;
    const descriptionId = `${formId}-description`;
    const resolvedVariant = variant ?? "sign-in";
    const resolvedFields = fields ?? defaultFields[resolvedVariant];
    const showError = hasContent(error);
    const showSuccess = !showError && hasContent(success);
    const showAlternatives = hasContent(sso) || hasContent(passkey);
    const showFooter = hasContent(recoveryHref) || hasContent(footer);

    return (
      <form
        ref={ref}
        aria-labelledby={titleId}
        aria-describedby={hasContent(description) ? descriptionId : undefined}
        aria-busy={pending || undefined}
        data-slot="auth-form"
        data-variant={resolvedVariant}
        data-pending={pending ? "true" : undefined}
        onSubmit={onSubmit}
        className={cn(authFormVariants({ variant: resolvedVariant }), className)}
        {...props}
      >
        <Card padding="lg" className="w-full">
          <CardHeader>
            <CardTitle
              as={headingAs}
              id={titleId}
              className="text-[var(--ui-font-size-xl)]"
            >
              {title}
            </CardTitle>
            {hasContent(description) ? (
              <CardDescription id={descriptionId}>
                {description}
              </CardDescription>
            ) : null}
          </CardHeader>

          <CardContent className="mt-5">
            {showError ? (
              <div data-slot="auth-form-error">
                <Alert variant="soft" tone="danger" description={error} />
              </div>
            ) : null}

            {showSuccess ? (
              <div data-slot="auth-form-success">
                <Alert variant="soft" tone="success" description={success} />
              </div>
            ) : null}

            <div data-slot="auth-form-fields" className="mt-4 grid min-w-0 gap-4">
              {resolvedFields.map((field, index) => {
                const fieldId = `${formId}-field-${index}`;
                const invalid = hasContent(field.error);

                return (
                  <Field
                    key={`${field.name}-${index}`}
                    htmlFor={fieldId}
                    label={field.label}
                    description={field.description}
                    error={field.error}
                    required={field.required}
                    state={invalid ? "error" : pending ? "disabled" : "default"}
                  >
                    <TextInput
                      id={fieldId}
                      name={field.name}
                      type={field.type ?? "text"}
                      autoComplete={resolveAutoComplete(field, resolvedVariant)}
                      placeholder={field.placeholder}
                      defaultValue={field.defaultValue}
                      required={field.required}
                      disabled={pending || field.disabled}
                      invalid={invalid}
                      autoCapitalize={
                        field.type === "email" || field.name === "email"
                          ? "none"
                          : undefined
                      }
                      spellCheck={
                        field.type === "password" || field.type === "email"
                          ? false
                          : undefined
                      }
                    />
                  </Field>
                );
              })}
            </div>

            <Button
              type="submit"
              block
              loading={pending}
              loadingLabel={pendingLabel}
              className="mt-5"
            >
              {submitLabel ?? defaultSubmitLabels[resolvedVariant]}
            </Button>

            {showAlternatives ? (
              <div data-slot="auth-form-alternatives" className="mt-5 grid gap-3">
                <Divider label="or" spacing="sm" />
                {hasContent(passkey) ? (
                  <div data-slot="auth-form-passkey">{passkey}</div>
                ) : null}
                {hasContent(sso) ? (
                  <div data-slot="auth-form-sso">{sso}</div>
                ) : null}
              </div>
            ) : null}
          </CardContent>

          {showFooter ? (
            <CardFooter className="flex-col items-stretch gap-3">
              {hasContent(recoveryHref) ? (
                <div data-slot="auth-form-recovery">
                  <Link href={recoveryHref ?? ""} variant="inline" size="sm">
                    {recoveryLabel ?? defaultRecoveryLabels[resolvedVariant]}
                  </Link>
                </div>
              ) : null}
              {hasContent(footer) ? (
                <div
                  data-slot="auth-form-footer"
                  className="text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
                >
                  {footer}
                </div>
              ) : null}
            </CardFooter>
          ) : null}
        </Card>
      </form>
    );
  },
);
AuthForm.displayName = "AuthForm";
