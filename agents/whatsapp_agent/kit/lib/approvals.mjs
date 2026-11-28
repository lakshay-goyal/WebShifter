// Signed approvals for headless builds. The agency harness collects the operator's design
// approval outside chat and hands the kit a file signed with a key the agent runner never sees:
//
//   { "schema": "urn:whatsappkit:approvals", "version": 1, "client_id": "acme",
//     "approvals": [ { "gate": "design", "approver": "Jane Doe", "approved_at": "2026-11-28T10:00:00Z",
//                      "covers_sha256": "<package digest at approval time>" } ],
//     "signature": "hmac-sha256:<hex over canonical JSON of everything except signature>" }
//
// The key comes from WHATSAPP_AGENT_APPROVAL_KEY (at least 32 characters). An approval only counts
// while the package still hashes to covers_sha256, exactly like an interactive `review`.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { canonicalJson } from './bundle.mjs';
export const APPROVALS_SCHEMA = 'urn:whatsappkit:approvals';
export const KEY_ENV = 'WHATSAPP_AGENT_APPROVAL_KEY';
export const GATES = ['design'];
export function approvalKey(env = process.env) {
  const key = env[KEY_ENV];
  if (!key || key.length < 32) throw new Error(`${KEY_ENV} must hold the approval signing key (at least 32 characters)`);
  return key;
}
const payloadOf = ({ signature: _signature, ...rest }) => rest;
export function signApprovals(doc, key) {
  return { ...payloadOf(doc), signature: `hmac-sha256:${createHmac('sha256', key).update(canonicalJson(payloadOf(doc))).digest('hex')}` };
}
export function verifyApprovals(doc, key, { client, digest }) {
  const problems = [];
  if (!doc || typeof doc !== 'object' || doc.schema !== APPROVALS_SCHEMA || doc.version !== 1) problems.push(`not an ${APPROVALS_SCHEMA} v1 document`);
  if (doc?.client_id !== client) problems.push(`client_id "${doc?.client_id}" is not "${client}"`);
  const want = typeof doc?.signature === 'string' ? signApprovals(doc, key).signature : '';
  const signed = !!want && doc.signature.length === want.length && timingSafeEqual(Buffer.from(doc.signature), Buffer.from(want));
  if (!signed) problems.push('signature does not verify with the configured key');
  const approvals = Array.isArray(doc?.approvals) ? doc.approvals : [];
  for (const gate of GATES) {
    const list = approvals.filter(a => a?.gate === gate);
    if (list.length !== 1) { problems.push(`gate ${gate}: expected exactly one approval, found ${list.length}`); continue; }
    const a = list[0];
    if (typeof a.approver !== 'string' || !a.approver.trim()) problems.push(`gate ${gate}: approver is missing`);
    if (typeof a.approved_at !== 'string' || Number.isNaN(Date.parse(a.approved_at))) problems.push(`gate ${gate}: approved_at is not a timestamp`);
    if (!/^[0-9a-f]{64}$/.test(a.covers_sha256 ?? '')) problems.push(`gate ${gate}: covers_sha256 is missing`);
    else if (signed && a.covers_sha256 !== digest) problems.push(`gate ${gate}: superseded — the package changed after approval`);
  }
  for (const a of approvals) if (!GATES.includes(a?.gate)) problems.push(`unknown gate "${a?.gate}"`);
  return { ok: !problems.length, problems, approval: approvals.find(a => a?.gate === 'design') ?? null };
}
