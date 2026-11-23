type LockStore = {
  settingsWriteLock: {
    create(args: { data: { shop: string } }): Promise<unknown>;
    delete(args: { where: { shop: string } }): Promise<unknown>;
  };
};
/** Durable unique key, never timed out while an API request may still be running. */
export async function withSettingsWriteLock<T>(
  db: LockStore,
  shop: string,
  write: () => Promise<T>,
): Promise<T> {
  try {
    await db.settingsWriteLock.create({ data: { shop } });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    )
      throw new Response(
        "Another settings publication is active. Retry after it finishes. If the app crashed, an operator must recover the publication lock.",
        { status: 409 },
      );
    throw error;
  }
  try {
    return await write();
  } finally {
    await db.settingsWriteLock.delete({ where: { shop } });
  }
}
