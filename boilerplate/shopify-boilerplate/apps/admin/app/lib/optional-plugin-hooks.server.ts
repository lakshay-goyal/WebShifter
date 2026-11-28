/**
 * Optional lifecycle hooks contributed by add-on (premium) features. Base routes call these instead of importing
 * add-on code, so deleting an add-on folder never breaks the build: Vite resolves the glob at build time and an
 * absent folder simply contributes nothing. Hook failures never break the base request.
 */
export type OptionalPluginLifecycleHooks = {
  capturePremiumVerifiedAutomationEvent?: (shop: string, event: unknown) => Promise<void>;
  queuePremiumCustomerErasure?: (shop: string, customerId: string) => Promise<void>;
  disablePremiumOnUninstall?: (shop: string) => Promise<void>;
  queuePremiumShopErasure?: (shop: string) => Promise<void>;
};
type HookName = keyof OptionalPluginLifecycleHooks;

const registered: OptionalPluginLifecycleHooks[] = [];

/** Explicit registration (tests, or runtimes without Vite's import.meta.glob). */
export function registerOptionalPluginLifecycleHooks(hooks: OptionalPluginLifecycleHooks) {
  registered.push(hooks);
  return () => {
    const index = registered.indexOf(hooks);
    if (index >= 0) registered.splice(index, 1);
  };
}

let discovered: Promise<OptionalPluginLifecycleHooks[]> | null = null;
function discoverOptionalPluginLifecycleHooks(): Promise<OptionalPluginLifecycleHooks[]> {
  discovered ??= (async () => {
    let loaders: Record<string, () => Promise<unknown>> = {};
    try {
      loaders = import.meta.glob("../features/*-premium/premium-lifecycle-integration.server.ts");
    } catch {
      loaders = {}; // Not running under Vite (bun test): only explicitly registered hooks apply.
    }
    const modules: OptionalPluginLifecycleHooks[] = [];
    for (const load of Object.values(loaders)) {
      try {
        modules.push((await load()) as OptionalPluginLifecycleHooks);
      } catch {
        /* An add-on that fails to load is skipped. */
      }
    }
    return modules;
  })();
  return discovered;
}

/** Run every contributed implementation of a hook; errors are swallowed per hook. */
export async function runOptionalPluginLifecycleHook<K extends HookName>(
  name: K,
  ...args: Parameters<NonNullable<OptionalPluginLifecycleHooks[K]>>
): Promise<void> {
  const all = [...(await discoverOptionalPluginLifecycleHooks()), ...registered];
  for (const hooks of all) {
    const hook = hooks[name] as ((...a: unknown[]) => Promise<void>) | undefined;
    if (typeof hook !== "function") continue;
    try {
      await hook(...args);
    } catch {
      /* Add-on failure must not make native handling unavailable. */
    }
  }
}
