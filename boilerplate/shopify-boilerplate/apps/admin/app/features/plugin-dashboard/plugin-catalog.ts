/** Pages shared by every agent; a plugin's "Setup" link points here, so they never mark one plugin current. */
export const sharedAgentPages = [
  { label: "Agents", href: "/app/agents", icon: "chart" },
  { label: "Agents setup", href: "/app/setup", icon: "settings" },
  { label: "Agent packages", href: "/app/agent-packages", icon: "book" },
] as const;

import { clientPluginTier } from "./plugin-tier";

/**
 * Every first-party workspace the template ships; adding one never enables provider delivery.
 * `tier` decides which client gets it: create-client.sh scaffolds a client for exactly one tier
 * (see plugin-tier.ts), so a one-time client never lists a premium plugin and vice versa.
 * Premium plugins never link to a one-time screen: shared needs (connection, inbox, customer history) live on
 * tier-neutral engine screens, and tests/plugin-dashboard/plugin-tier.test.ts checks every link resolves.
 */
export const allPluginCatalog = [
  {
    id: "email",
    tier: "one-time",
    name: "Email marketing",
    description: "Create emails, arrange sequences and manage sending.",
    href: "/app/email-editor",
    icon: "mail",
    category: "Marketing",
    links: [
      { label: "Templates & sequences", href: "/app/email-editor" },
      { label: "Sending & activity", href: "/app/email-automation" },
      { label: "Setup", href: "/app/setup" },
    ],
  },
  {
    id: "whatsapp",
    tier: "one-time",
    name: "WhatsApp support",
    description:
      "Build your conversation flow and help customers from one inbox.",
    href: "/app/whatsapp",
    icon: "chat",
    category: "Customer support",
    links: [
      { label: "Chatbot flow", href: "/app/whatsapp" },
      { label: "Inbox & connection", href: "/app/whatsapp-inbox" },
      { label: "Setup", href: "/app/setup" },
    ],
  },
  {
    id: "pinterest",
    tier: "one-time",
    name: "Pinterest Agent",
    description: "Prepare your catalog, review Pins and organize your launch.",
    href: "/app/pinterest-agent",
    icon: "pin",
    category: "Marketing",
    links: [
      { label: "Launch workspace", href: "/app/pinterest-agent" },
      { label: "Setup", href: "/app/setup" },
    ],
  },
  {
    id: "email-premium",
    tier: "premium",
    name: "Email Premium",
    description: "Review email performance, customer insights and campaigns.",
    href: "/app/email-agent-premium",
    icon: "mail",
    category: "Growth",
    links: [
      { label: "Performance & campaigns", href: "/app/email-agent-premium" },
      { label: "Customer history", href: "/app/marketing" },
      { label: "Setup", href: "/app/setup" },
    ],
  },
  {
    id: "whatsapp-premium",
    tier: "premium",
    name: "WhatsApp Premium",
    description: "Review support performance and prepare approved outreach.",
    href: "/app/whatsapp-premium",
    icon: "chat",
    category: "Growth",
    links: [
      { label: "Performance & outreach", href: "/app/whatsapp-premium" },
      { label: "Inbox & connection", href: "/app/whatsapp-inbox" },
      { label: "Setup", href: "/app/setup" },
    ],
  },
  {
    id: "pinterest-premium",
    tier: "premium",
    name: "Pinterest Premium",
    description: "Plan content, review growth and schedule approved Pins.",
    href: "/app/pinterest-agent-premium",
    icon: "pin",
    category: "Growth",
    links: [
      { label: "Growth workspace", href: "/app/pinterest-agent-premium" },
      { label: "Setup", href: "/app/setup" },
    ],
  },
] as const;
export type PluginId = (typeof allPluginCatalog)[number]["id"];
export type PluginTier = (typeof allPluginCatalog)[number]["tier"];

/** The plugins this client may list, add and open: only its own tier ("all" in the template). */
export const pluginCatalog = allPluginCatalog.filter(
  (plugin) => clientPluginTier === "all" || plugin.tier === clientPluginTier,
);
export interface PluginWorkspaceSummary {
  id: PluginId;
  added: boolean;
  active: boolean;
}
