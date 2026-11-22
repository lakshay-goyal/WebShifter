import {
  readFile,
  readdir,
  writeFile,
  realpath,
  stat,
  chmod,
} from "node:fs/promises";
import { resolve, sep } from "node:path";
import { validateEmailAutomationRuntimePackage } from "../apps/admin/app/features/email-marketing/email-workflow-package-validation";
const [source, destination] = process.argv.slice(2);
if (!source || !destination)
  throw new Error(
    "Usage: bun scripts/email-automation-export.mjs <email_agent/output> <bundle.json>",
  );
const root = await realpath(source);
async function read(relative) {
  const file = await realpath(resolve(root, relative));
  if (!file.startsWith(root + sep) || (await stat(file)).size > 500_000)
    throw new Error(`Invalid package file: ${relative}`);
  return readFile(file, "utf8");
}
const workflows = [];
const emails = Object.create(null);
const files = (await readdir(resolve(root, "workflows")))
  .filter((file) => file.endsWith(".workflow.json"))
  .sort();
if (files.length > 30) throw new Error("Too many workflows");
for (const file of files) {
  const workflow = JSON.parse(await read(`workflows/${file}`));
  workflows.push(workflow);
  if (!Array.isArray(workflow.steps)) throw new Error("Invalid workflow steps");
  for (const step of workflow.steps) {
    if (step.type !== "send_email" || emails[step.email_id]) continue;
    if (!/^em_[a-z0-9_]{3,80}$/.test(step.email_id || ""))
      throw new Error("Invalid email ID");
    const base = `templates/${step.email_id}/en`;
    const content = JSON.parse(
      await read(`content/${step.email_id}.en.content.json`),
    );
    emails[step.email_id] = {
      subject: content.subject,
      html: await read(`${base}/email.html`),
      text: await read(`${base}/email.txt`),
    };
  }
}
const bundle = validateEmailAutomationRuntimePackage({
  schema: "agency-email-bundle/v1",
  workflows,
  emails,
});
await writeFile(destination, JSON.stringify(bundle), { mode: 0o600 });
await chmod(destination, 0o600);
console.log(
  `Wrote ${workflows.length} workflows and ${Object.keys(emails).length} templates; sending remains disabled until owner activation.`,
);
