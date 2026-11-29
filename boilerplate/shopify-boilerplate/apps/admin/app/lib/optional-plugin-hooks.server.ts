/**
 * Optional hooks contributed by tier-specific plugins. Shared infrastructure and engine routes call these instead
 * of importing plugin code, so deleting a plugin folder never breaks the build: Vite resolves the globs at build
 * time and an absent folder simply contributes nothing. Hook failures never break the base request.
 *
 * - Premium add-ons contribute `features/*-premium/premium-lifecycle-integration.server.ts`.
 * - One-time plugins contribute `features/<plugin>/one-time-plugin-integration.server.ts`; a premium client has
 *   none, so every one-time hook is a no-op there.
 *
 * Add new hook names to `OptionalPluginLifecycleHooks` (types only: import types from engine folders, never from
 * a tier-specific folder).
 */
import type { AuthenticatedEmailAutomationEvent } from "../features/email-engine/email-automation-event-contract";
import type { ShopifyWebhookContext } from "../features/email-engine/email-commerce-webhook-context";

import type { AgentPackageKindProvider } from "../features/agency-setup/agent-package-kinds.server";
import type { WhatsAppConversationAutomation } from "../features/whatsapp-engine/whatsapp-conversation-automation";

export type OptionalPluginLifecycleHooks = {
  // Premium add-ons.
  capturePremiumVerifiedAutomationEvent?: (shop: string, event: unknown) => Promise<void>;
  queuePremiumCustomerErasure?: (shop: string, customerId: string) => Promise<void>;
  disablePremiumOnUninstall?: (shop: string) => Promise<void>;
  queuePremiumShopErasure?: (shop: string) => Promise<void>;
  // One-time plugins.
  /** WhatsApp chatbot automation (one-time chatbot plugin); without it inbound messages go to the inbox. */
  whatsAppConversationAutomation?: WhatsAppConversationAutomation;
  /** Email Marketing: verified storefront event → native sequences; resolves to the number of jobs queued. */
  enrollNativeEmailAutomationEvent?: (shop: string, event: AuthenticatedEmailAutomationEvent) => Promise<number>;
  /** Email Marketing: HMAC-verified commerce webhook → native email events, once per webhook id; may throw (retry). */
  handleNativeEmailCommerceWebhook?: (context: ShopifyWebhookContext) => Promise<void>;
  /** /app/agent-packages: the package kind (email or WhatsApp drafts) a one-time plugin imports and edits. */
  agentPackageKind?: AgentPackageKindProvider;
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
      loaders = {
        ...import.meta.glob("../features/*-premium/premium-lifecycle-integration.server.ts"),
        ...import.meta.glob("../features/*/one-time-plugin-integration.server.ts"),
      };
    } catch {
      loaders = {}; // Not running under Vite (bun test): only explicitly registered hooks apply.
    }
    const modules: OptionalPluginLifecycleHooks[] = [];
    for (const load of Object.values(loaders)) {
      try {
        modules.push((await load()) as OptionalPluginLifecycleHooks);
      } catch {
        /* A plugin that fails to load is skipped. */
      }
    }
    return modules;
  })();
  return discovered;
}

/** Every contributed implementation of a hook, discovered modules first. Empty when no plugin provides it. */
export async function listOptionalPluginHooks<K extends HookName>(
  name: K,
): Promise<NonNullable<OptionalPluginLifecycleHooks[K]>[]> {
  const all = [...(await discoverOptionalPluginLifecycleHooks()), ...registered];
  const found: NonNullable<OptionalPluginLifecycleHooks[K]>[] = [];
  for (const hooks of all) {
    const hook = hooks[name];
    if (hook !== undefined && hook !== null) found.push(hook as NonNullable<OptionalPluginLifecycleHooks[K]>);
  }
  return found;
}

/** Run every contributed implementation of a function hook; errors are swallowed per hook. */
export async function runOptionalPluginLifecycleHook<K extends HookName>(
  name: K,
  ...args: Parameters<Extract<NonNullable<OptionalPluginLifecycleHooks[K]>, (...a: never[]) => unknown>>
): Promise<void> {
  for (const hook of await listOptionalPluginHooks(name)) {
    if (typeof hook !== "function") continue;
    try {
      await (hook as (...a: unknown[]) => Promise<unknown>)(...args);
    } catch {
      /* Plugin failure must not make engine handling unavailable. */
    }
  }
}
