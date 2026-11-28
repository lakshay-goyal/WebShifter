// Signed approvals file for headless runs. The agency harness collects the three gate approvals from a human
// (outside chat) and hands the kit a file signed with an HMAC key it does not give to the agent runner:
//
//   { "schema": "urn:emailkit:approvals", "version": 1, "store_id": "acme",
//     "approvals": [ { "gate": "profile", "approver": "Jane Doe", "approved_at": "2026-11-28T10:00:00Z",
//                      "covers_sha256": "<approvalCoversHash at the time of approval>" }, … ],
//     "signature": "hmac-sha256:<hex over RFC 8785 canonical JSON of everything except signature>" }
//
// The key comes from EMAILKIT_APPROVAL_KEY (at least 32 characters). An approval only counts while the artifacts it
// covers still hash to covers_sha256, exactly like an interactive `manifest approve`.
import crypto from 'node:crypto';
import { canonicalJson } from './hash.mjs';
import { EnvError } from './cli.mjs';

export const APPROVALS_SCHEMA = 'urn:emailkit:approvals';
export const KEY_ENV = 'EMAILKIT_APPROVAL_KEY';
export const GATES = ['profile', 'plan', 'release'];

export function approvalKey(env = process.env) {
  const key = env[KEY_ENV];
  if (!key || key.length < 32) throw new EnvError(`${KEY_ENV} must hold the approval signing key (at least 32 characters).`, `export ${KEY_ENV}=<secret from the agency secret store>`);
  return key;
}

const payloadOf = ({ signature: _s, ...rest }) => rest;
export function signApprovals(doc, key) {
  const mac = crypto.createHmac('sha256', key).update(canonicalJson(payloadOf(doc))).digest('hex');
  return { ...payloadOf(doc), signature: `hmac-sha256:${mac}` };
}

/** @returns {{ok:boolean, problems:string[], approvals:object[]}} */
export function verifyApprovals(doc, key, { store, currentHash }) {
  const problems = [];
  if (!doc || typeof doc !== 'object' || doc.schema !== APPROVALS_SCHEMA || doc.version !== 1) problems.push(`not an ${APPROVALS_SCHEMA} v1 document`);
  if (doc?.store_id !== store) problems.push(`store_id "${doc?.store_id}" is not "${store}"`);
  const want = typeof doc?.signature === 'string' ? signApprovals(doc, key).signature : '';
  const sigOk = want && doc.signature.length === want.length && crypto.timingSafeEqual(Buffer.from(doc.signature), Buffer.from(want));
  if (!sigOk) problems.push('signature does not verify with the configured key');
  const approvals = Array.isArray(doc?.approvals) ? doc.approvals : [];
  for (const gate of GATES) {
    const list = approvals.filter((a) => a?.gate === gate);
    if (list.length !== 1) { problems.push(`gate ${gate}: expected exactly one approval, found ${list.length}`); continue; }
    const a = list[0];
    if (typeof a.approver !== 'string' || !a.approver.trim()) problems.push(`gate ${gate}: approver is missing`);
    if (typeof a.approved_at !== 'string' || Number.isNaN(Date.parse(a.approved_at))) problems.push(`gate ${gate}: approved_at is not a timestamp`);
    if (!/^[0-9a-f]{64}$/.test(a.covers_sha256 ?? '')) problems.push(`gate ${gate}: covers_sha256 is missing`);
    else if (sigOk && a.covers_sha256 !== currentHash(gate)) problems.push(`gate ${gate}: superseded — the approved artifacts changed after approval`);
  }
  for (const a of approvals) if (!GATES.includes(a?.gate)) problems.push(`unknown gate "${a?.gate}"`);
  return { ok: !problems.length, problems, approvals };
}
