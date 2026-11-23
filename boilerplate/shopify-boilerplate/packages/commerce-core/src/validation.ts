export type Validator<T> = (value: T) => string | null;

export type FormSchema<T extends Record<string, unknown>> = {
  [K in keyof T]?: readonly Validator<T[K]>[];
};

export type FormErrors<T extends Record<string, unknown>> = Partial<
  Record<keyof T, string[]>
>;

export const DEFAULT_EMAIL_PATTERN =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return DEFAULT_EMAIL_PATTERN.test(normalizeEmail(value)) && value.length <= 254;
}

export function required(message = "This field is required."): Validator<string> {
  return (value) => (value.trim().length === 0 ? message : null);
}

export function emailValidator(message = "Enter a valid email address."): Validator<string> {
  return (value) => (value.trim() === "" || isValidEmail(value) ? null : message);
}

export function minLength(length: number, message?: string): Validator<string> {
  return (value) =>
    value.trim().length >= length
      ? null
      : message ?? `Use at least ${length} characters.`;
}

export function maxLength(length: number, message?: string): Validator<string> {
  return (value) =>
    value.trim().length <= length
      ? null
      : message ?? `Use at most ${length} characters.`;
}

export function patternValidator(
  pattern: RegExp,
  message = "Enter a valid value.",
): Validator<string> {
  return (value) => (value.trim() === "" || pattern.test(value) ? null : message);
}

export function validateForm<T extends Record<string, unknown>>(
  values: T,
  schema: FormSchema<T>,
): FormErrors<T> {
  const errors: FormErrors<T> = {};
  for (const key of Object.keys(schema) as (keyof T)[]) {
    const validators = schema[key];
    if (!validators) continue;
    const messages = validators
      .map((validator) => validator(values[key]))
      .filter((message): message is string => Boolean(message));
    if (messages.length > 0) errors[key] = messages;
  }
  return errors;
}

export function hasFormErrors<T extends Record<string, unknown>>(
  errors: FormErrors<T>,
): boolean {
  return Object.values(errors).some((messages) => (messages?.length ?? 0) > 0);
}
