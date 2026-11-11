/** Never interpret an upstream GraphQL failure as empty business data. */
export function readGraphqlData<T>(body: {
  data?: T | null;
  errors?: readonly unknown[];
}): T {
  if (body.errors?.length || body.data == null)
    throw new Error("The commerce service is unavailable. Please retry.");
  return body.data;
}
export function readMutationPayload<
  T extends Record<string, { userErrors?: readonly { message: string }[] }>,
  K extends keyof T,
>(body: { data?: T | null; errors?: readonly unknown[] }, key: K): T[K] {
  const payload = readGraphqlData(body)[key];
  if (!payload) throw new Error("Missing mutation result");
  if (payload.userErrors?.length)
    throw new Error(
      payload.userErrors.map((error) => error.message).join("; "),
    );
  return payload;
}
