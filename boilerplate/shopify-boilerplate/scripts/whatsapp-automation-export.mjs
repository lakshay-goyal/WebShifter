#!/usr/bin/env node
import { readFileSync, writeFileSync, realpathSync, lstatSync } from "node:fs";
import { resolve, relative } from "node:path";
import { validateWhatsAppChatbotWorkflowPackage } from "../apps/admin/app/features/whatsapp-support/whatsapp-chatbot-workflow-engine.mjs";
const [source, destination] = process.argv.slice(2);
try {
  if (!source || !destination)
    throw new Error(
      "Usage: node scripts/whatsapp-automation-export.mjs <canonical-package-directory> <new-bundle.json>",
    );
  const root = realpathSync(source),
    load = (path) => {
      const full = resolve(root, path),
        parts = relative(root, full).split("/");
      let cursor = root;
      for (const part of parts) {
        cursor = resolve(cursor, part);
        if (lstatSync(cursor).isSymbolicLink())
          throw new Error("Symlink artifacts are refused");
      }
      return JSON.parse(readFileSync(full, "utf8"));
    };
  const profile = load("business-profile.json");
  const bundle = validateWhatsAppChatbotWorkflowPackage({
    version: "1.0.0",
    profile: {
      name: profile.name,
      languages: profile.languages,
      default_language: profile.default_language,
      facts: profile.facts
        .filter((f) => f.status === "confirmed")
        .map(({ id, text, status }) => ({ id, text, status })),
    },
    graph: load("workflows/chatbot.json"),
    messages: load("messages/catalogue.json").messages,
    templates: load("templates/catalogue.json").templates,
  });
  writeFileSync(resolve(destination), JSON.stringify(bundle, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log(
    `Exported ${bundle.graph.nodes.length} steps and ${bundle.messages.length} messages. Import as a draft; publishing is a separate client action.`,
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
