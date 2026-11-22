/** Supported first-party workspaces; adding one never enables provider delivery. */
export const pluginCatalog = [
  {
    id: "email",
    name: "Email marketing",
    description: "Create emails, arrange sequences and manage sending.",
    href: "/app/email-editor",
    icon: "mail",
    category: "Marketing",
    links: [
      { label: "Templates & sequences", href: "/app/email-editor" },
      { label: "Sending & activity", href: "/app/email-automation" },
    ],
  },
  {
    id: "whatsapp",
    name: "WhatsApp support",
    description:
      "Build your conversation flow and help customers from one inbox.",
    href: "/app/whatsapp",
    icon: "chat",
    category: "Customer support",
    links: [],
  },
  {
    id: "pinterest",
    name: "Pinterest Agent",
    description: "Prepare your catalog, review Pins and organize your launch.",
    href: "/app/pinterest-agent",
    icon: "pin",
    category: "Marketing",
    links: [],
  },
  {
    id: "email-premium",
    name: "Email Premium",
    description: "Review email performance, customer insights and campaigns.",
    href: "/app/email-agent-premium",
    icon: "mail",
    category: "Growth",
    links: [],
  },
  {
    id: "whatsapp-premium",
    name: "WhatsApp Premium",
    description: "Review support performance and prepare approved outreach.",
    href: "/app/whatsapp-premium",
    icon: "chat",
    category: "Growth",
    links: [],
  },
  {
    id: "pinterest-premium",
    name: "Pinterest Premium",
    description: "Plan content, review growth and schedule approved Pins.",
    href: "/app/pinterest-agent-premium",
    icon: "pin",
    category: "Growth",
    links: [],
  },
] as const;
export type PluginId = (typeof pluginCatalog)[number]["id"];
export interface PluginWorkspaceSummary {
  id: PluginId;
  added: boolean;
  active: boolean;
}
