// Rules behind `validate runtime --store <id>`: the plugin runtime profile (RT-01 … RT-19, lib/runtime-profile.mjs)
// applied to the canonical workflows and their compiled templates.
import { loadStorePackage } from '../plugin-bundle.mjs';
import { checkRuntimeCompatibility } from '../runtime-profile.mjs';
import { finding } from '../findings.mjs';

export async function check({ root }) {
  const { workflows, emails, missing } = loadStorePackage(root);
  const out = checkRuntimeCompatibility({ workflows, emails });
  for (const rel of missing) out.push(finding({ check: 'RT-15', severity: 'critical', area: 'template', artifact: rel, message: `${rel} is missing, so the email cannot be exported to the runtime.`, recommended_fix: 'Build the content and template first.', owner_skill: 'email-template-builder' }));
  return out;
}
