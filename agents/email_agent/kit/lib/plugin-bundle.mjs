// agency-email-bundle/v1: the package format both agency plugin runtimes import (Shopify app and WordPress module).
// Layout: { schema, meta?, workflows: [workflow JSON], emails: { <email_id>: { subject, html, text } } }.
// meta.package_revision is sha256 over the RFC 8785 canonical JSON of the bundle without meta.
import fs from 'node:fs';
import path from 'node:path';
import { canonicalJson, sha256 } from './hash.mjs';
import { readJson } from './paths.mjs';
import { KIT_DIR } from './paths.mjs';

export const BUNDLE_SCHEMA = 'agency-email-bundle/v1';
export const AGENT_NAME = 'email_agent';
export const agentVersion = () => readJson(path.join(KIT_DIR, 'package.json')).version;

/** Read workflows and their compiled emails from a store directory. Missing parts are reported, not thrown. */
export function loadStorePackage(root) {
  const dir = path.join(root, 'workflows');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.workflow.json')).sort() : [];
  const workflows = [];
  const emails = {};
  const missing = [];
  for (const f of files) {
    const rel = `workflows/${f}`;
    let wf;
    try { wf = readJson(path.join(root, rel)); } catch { missing.push(rel); continue; }
    workflows.push({ rel, wf });
    for (const s of Array.isArray(wf.steps) ? wf.steps : []) {
      if (s.type !== 'send_email' || emails[s.email_id] || !/^em_[a-z0-9_]{3,80}$/.test(s.email_id ?? '')) continue;
      const parts = { content: `content/${s.email_id}.en.content.json`, html: `templates/${s.email_id}/en/email.html`, text: `templates/${s.email_id}/en/email.txt` };
      const absent = Object.values(parts).filter((p) => !fs.existsSync(path.join(root, p)));
      if (absent.length) { missing.push(...absent); continue; }
      emails[s.email_id] = {
        subject: readJson(path.join(root, parts.content)).subject,
        html: fs.readFileSync(path.join(root, parts.html), 'utf8'),
        text: fs.readFileSync(path.join(root, parts.text), 'utf8'),
        artifact: parts.html,
      };
    }
  }
  return { workflows, emails, missing };
}

/** sha256 revision of a bundle, ignoring meta. */
export function packageRevision(bundle) {
  const { meta: _meta, ...rest } = bundle;
  return `sha256:${sha256(canonicalJson(rest))}`;
}

/** Assemble the bundle. Workflows are copied unchanged except status, which the caller decides. */
export function assembleBundle({ workflows, emails, tenant, generatedAt, runtimeProfile = 'email/2', meta = true }) {
  const usedEmails = {};
  for (const wf of workflows) for (const s of wf.steps ?? []) if (s.type === 'send_email') {
    const { subject, html, text } = emails[s.email_id];
    usedEmails[s.email_id] = { subject, html, text };
  }
  const bundle = { schema: BUNDLE_SCHEMA, workflows, emails: usedEmails };
  if (!meta) return bundle;
  return {
    schema: BUNDLE_SCHEMA,
    meta: { tenant, package_revision: packageRevision(bundle), agent: { name: AGENT_NAME, version: agentVersion() }, generated_at: generatedAt, runtime_profile: runtimeProfile },
    workflows,
    emails: usedEmails,
  };
}

/** Structural check of a bundle's envelope and meta (the per-workflow checks are the runtime-profile rules). */
export function checkBundleEnvelope(bundle, profile) {
  const problems = [];
  if (!bundle || typeof bundle !== 'object' || bundle.schema !== BUNDLE_SCHEMA) problems.push(`schema must be ${BUNDLE_SCHEMA}`);
  if (!Array.isArray(bundle?.workflows) || !bundle.workflows.length) problems.push('workflows must be a non-empty array');
  if (!bundle?.emails || typeof bundle.emails !== 'object' || Array.isArray(bundle.emails)) problems.push('emails must be an object');
  for (const wf of bundle?.workflows ?? []) if (wf.status !== profile.bundle.required_workflow_status) problems.push(`${wf.workflow_id}: status must be ${profile.bundle.required_workflow_status}`);
  const m = bundle?.meta;
  if (m !== undefined) {
    const f = profile.bundle.meta.fields;
    if (!m || typeof m !== 'object' || Array.isArray(m)) problems.push('meta must be an object');
    else {
      for (const k of Object.keys(m)) if (!f[k]) problems.push(`meta.${k} is not a meta field`);
      if (m.tenant !== undefined && (typeof m.tenant !== 'string' || m.tenant.length > f.tenant.max_length)) problems.push('meta.tenant');
      if (m.package_revision !== undefined && !new RegExp(f.package_revision.pattern).test(m.package_revision)) problems.push('meta.package_revision format');
      if (m.package_revision !== undefined && m.package_revision !== packageRevision(bundle)) problems.push('meta.package_revision does not match the bundle');
      if (m.runtime_profile !== undefined && !f.runtime_profile.enum.includes(m.runtime_profile)) problems.push('meta.runtime_profile');
      if (m.generated_at !== undefined && Number.isNaN(Date.parse(m.generated_at))) problems.push('meta.generated_at');
      if (m.agent !== undefined && (typeof m.agent?.name !== 'string' || typeof m.agent?.version !== 'string')) problems.push('meta.agent');
    }
  }
  return problems;
}
