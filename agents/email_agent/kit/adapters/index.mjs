// Adapter registry (PRD §18.10). A target without an adapter gets the generic adapter, flagged `fallback: true`,
// so the handoff can say plainly that no adapter exists for it (IH-7).
import generic from './generic.mjs';
import klaviyo from './klaviyo.mjs';
import shopify from './shopify.mjs';
import customStorefront from './custom-storefront.mjs';

const ADAPTERS = { generic, klaviyo, shopify, 'custom-storefront': customStorefront };

/** Handoff target names: a folder name under handoff/. */
export const TARGET_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;

/** Names of the targets that have an adapter, sorted. */
export function listAdapters() { return Object.keys(ADAPTERS).sort(); }

/**
 * @param {string} target
 * @returns {object} the target's adapter, or the generic adapter with `fallback: true` and `requested: <target>`.
 */
export function getAdapter(target) {
  if (Object.hasOwn(ADAPTERS, target)) return ADAPTERS[target];
  const caps = generic.capabilities();
  return { ...generic, fallback: true, requested: target, capabilities: () => ({ ...caps, fallback: true, requested: target }) };
}
