/**
 * The plugin tier this client was scaffolded for. The template ships "all" so every plugin
 * stays testable here; create-client.sh (via .agents/harness/scaffold.py --tier) rewrites
 * this literal to "one-time" or "premium" in each client. Do not edit it by hand in a client:
 * re-scaffold, or change the tier deliberately and record it in context/plugins.md.
 */
export const clientPluginTier = "all" as "all" | "one-time" | "premium";
