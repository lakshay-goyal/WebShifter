// Convert a validated authoring package into the runtime bundle both plugins import.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateWhatsAppChatbotWorkflowPackage, WHATSAPP_RUNTIME_PROFILE } from './runtime-engine.mjs';
export const agentVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

/** Canonical JSON: keys sorted recursively, no whitespace, unicode and slashes unescaped. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value).filter(k => value[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function packageRevision(bundle) {
  const { meta, ...rest } = bundle;
  return `sha256:${createHash('sha256').update(canonicalJson(rest)).digest('hex')}`;
}
/**
 * Runtime bundle = what scripts/whatsapp-automation-export.mjs (Shopify) and
 * bin/export-whatsapp-workflow-package.php (WordPress) produce, plus the optional meta block.
 * Knowledge articles and the support plan stay authoring data: their answers are already
 * compiled into message copy and confirmed facts, and the deterministic runtime never routes
 * by intent, so shipping them would only duplicate copy the client cannot edit in one place.
 */
export function buildRuntimeBundle(data, { tenant, generatedAt = new Date().toISOString(), meta = true } = {}) {
  const p = data.profile;
  const bundle = {
    version: '1.0.0',
    profile: { name: p.name, languages: p.languages, default_language: p.default_language,
      facts: p.facts.filter(f => f.status === 'confirmed').map(({ id, text, status }) => ({ id, text, status })) },
    graph: data.workflow,
    messages: data.messages.messages,
    templates: data.templates.templates,
  };
  const checked = validateWhatsAppChatbotWorkflowPackage(bundle);
  if (!meta) return checked;
  return { ...checked, meta: { tenant: tenant ?? p.client_id, package_revision: packageRevision(checked),
    agent: { name: 'whatsapp_agent', version: agentVersion }, generated_at: generatedAt, runtime_profile: WHATSAPP_RUNTIME_PROFILE } };
}
/** Runtime-profile check: the plugin validator (shared engine) must accept the export. */
export function checkRuntimeBundle(data) {
  try { buildRuntimeBundle(data, { meta: false }); return []; }
  catch (error) { return [{ code: 'RUNTIME_PROFILE', file: 'bundle', message: error.message }]; }
}
