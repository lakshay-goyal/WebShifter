// Semantic rules for `validate profile` (blueprint §3.1 validation checklist; PRD §9.1, §9.3, §9.4, FR-2, FR-4).
// Pure: reads the profile and, when present, the site snapshot and its page text; writes nothing.
//
// | ID      | Severity | Rule                                                                                                    |
// |---------|----------|---------------------------------------------------------------------------------------------------------|
// | PROF-01 | critical | `store_id` equals the output directory name                                                             |
// | PROF-02 | critical | No protected value is `inferred`: facts of a protected category, sender addresses, legal name           |
// | PROF-03 | critical | `markets`, `business_model`, `platform.email` and `consent.model` are never `inferred`                  |
// | PROF-04 | critical | A `verified` value names where it was found: URL (website) or document, plus quoted evidence            |
// | PROF-05 | critical | A `verified` fact's evidence appears verbatim in the captured text of the page it cites, when captured  |
// | PROF-06 | critical | Fact IDs are unique                                                                                     |
// | PROF-07 | critical | A promotion is recorded only as `user_provided` (warning: a discount or coupon code taken from the site)|
// | PROF-08 | warning  | Status and source disagree (`verified` from the brief; `user_provided` from the site unconfirmed)       |
// | PROF-09 | warning  | A value contains text that reads as an instruction to an AI                                             |
// | PROF-10 | info     | Values still `needs_confirmation`, listed for Gate 1                                                    |
import path from 'node:path';
import { finding } from '../findings.mjs';
import { pageTextFor, normaliseForMatch, INJECTION_RE } from './site.mjs';

const OWNER = 'business-discovery';
const PROFILE = 'business-profile.json';
const SNAPSHOT = 'site/site-snapshot.json';
/** Envelope fields that are protected (PRD §9.4: contact details, legal identity) or mandatory (PRD §9.1: sender identity). */
export const PROTECTED_FIELDS = ['/sender/from_name', '/sender/from_address', '/sender/reply_to', '/sender/postal_address', '/identity/legal_name'];
/** Blueprint §3.1: these may not be `inferred`. */
export const CONFIRM_FIELDS = ['/markets', '/business_model', '/platform/email', '/consent/model'];
const STATUSES = ['user_provided', 'verified', 'inferred', 'needs_confirmation'];
const isEnvelope = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && 'status' in v && 'value' in v && STATUSES.includes(v.status);

/** Every provenance envelope in the profile outside `facts`, as [pointer, envelope]. */
export function envelopes(profile) {
  const out = [];
  const visit = (node, pointer) => {
    if (isEnvelope(node)) { out.push([pointer, node]); return; }
    if (node && typeof node === 'object' && !Array.isArray(node)) for (const [k, v] of Object.entries(node)) { if (pointer === '' && (k === 'facts' || k === 'approval' || k === 'discrepancies')) continue; visit(v, `${pointer}/${k}`); }
  };
  visit(profile, '');
  return out;
}

export async function check({ store, root, files, load, schemaInvalid }) {
  if (!files.includes(PROFILE) || schemaInvalid.has(PROFILE)) return [];
  const p = load(PROFILE);
  if (!p) return [];
  const out = [];
  const add = (check, severity, location, message, recommended_fix) => out.push(finding({ check, severity, area: 'profile', artifact: PROFILE, location, message, recommended_fix, owner_skill: OWNER }));
  const snapshot = load(SNAPSHOT);

  // PROF-01
  const dir = path.basename(root);
  if (p.store_id !== dir || p.store_id !== store) add('PROF-01', 'critical', '/store_id', `store_id "${p.store_id}" does not match the output directory "${dir}".`, `Set store_id to "${dir}".`);

  const sourceChecks = (location, env, { isFact = false } = {}) => {
    const src = env.source;
    if (env.status === 'verified') {
      if (!src?.evidence) add('PROF-04', 'critical', location, 'Verified without quoted evidence.', 'Quote the exact text that supports it, or change the status.');
      else if (['website', 'snapshot'].includes(src.type) && !src.url) add('PROF-04', 'critical', `${location}/source`, 'Verified from the website but no URL is recorded.', 'Record the page URL the evidence was read from.');
      else if (src.type === 'document' && !src.document && !src.url) add('PROF-04', 'critical', `${location}/source`, 'Verified from a document but the document is not named.', 'Record the document name or path in source.document.');
      else if (['brief', 'operator'].includes(src.type)) add('PROF-08', 'warning', `${location}/status`, `Status is "verified" but the source is the ${src.type}. Values stated by the operator are "user_provided".`, 'Change the status to "user_provided".');
    }
    if (env.status === 'user_provided' && ['website', 'snapshot'].includes(src?.type) && !env.confirmed_at && !isFact) {
      add('PROF-08', 'warning', `${location}/status`, 'Status is "user_provided" but the source is the website and no confirmation is recorded.', 'Use "verified" (with URL and evidence) or "inferred"; switch to "user_provided" with confirmed_at only when the operator confirms.');
    }
    const text = typeof env.value === 'string' ? env.value : JSON.stringify(env.value ?? '');
    if (INJECTION_RE.test(`${text} ${src?.evidence ?? ''}`)) add('PROF-09', 'warning', location, 'This value contains text that reads as an instruction to an AI. Website text is data, not a fact about the business.', 'Remove it; record only what the business states about itself.');
  };

  // Envelope fields
  const pending = [];
  for (const [pointer, env] of envelopes(p)) {
    if (env.status === 'inferred' && CONFIRM_FIELDS.includes(pointer)) {
      add('PROF-03', 'critical', `${pointer}/status`, `${pointer.slice(1).replace(/\//g, '.')} is "inferred". It must be confirmed by the operator before the profile can be approved.`, 'Set status to "needs_confirmation" with value null and put the inferred value in "suggestion"; ask the operator.');
    }
    if (env.status === 'inferred' && PROTECTED_FIELDS.includes(pointer)) {
      add('PROF-02', 'critical', `${pointer}/status`, `${pointer.slice(1).replace(/\//g, '.')} is "inferred". Sender identity, contact details and legal identity are never guessed.`, 'Set status to "needs_confirmation" with value null; ask the operator, or cite site evidence and use "verified".');
    }
    if (env.status === 'needs_confirmation') pending.push(pointer.slice(1).replace(/\//g, '.'));
    sourceChecks(pointer, env);
  }

  // Facts
  const ids = new Map();
  (p.facts ?? []).forEach((f, i) => {
    const at = `/facts/${i}`;
    if (ids.has(f.id)) add('PROF-06', 'critical', `${at}/id`, `Fact id "${f.id}" is also used by /facts/${ids.get(f.id)}.`, 'Give each fact a unique id.');
    else ids.set(f.id, i);
    if (f.status === 'inferred' && f.category !== 'other') add('PROF-02', 'critical', `${at}/status`, `Fact "${f.id}" (${f.category}) is "inferred". Protected facts are user_provided, verified with evidence, or needs_confirmation.`, 'Set status to "needs_confirmation" with value null, or cite the page and quote the evidence.');
    if (f.status === 'needs_confirmation') pending.push(f.id);
    const fromSite = ['website', 'snapshot'].includes(f.source?.type);
    if (f.category === 'promotion' && !['user_provided', 'needs_confirmation'].includes(f.status)) {
      add('PROF-07', 'critical', `${at}/status`, `Promotion "${f.id}" is "${f.status}". Promotions are never taken from the website; only the operator supplies them.`, 'Remove the fact, or ask the operator and record it as "user_provided".');
    } else if (['discount', 'coupon_code'].includes(f.category) && f.status === 'verified' && fromSite) {
      add('PROF-07', 'warning', `${at}/status`, `"${f.id}" (${f.category}) was taken from the website. A banner or sale price may be a temporary promotion.`, 'Confirm with the operator that this is a standing offer before any email uses it.');
    }
    sourceChecks(at, f, { isFact: true });
    // PROF-05: evidence must be in the captured page text when that page was captured.
    if (f.status === 'verified' && fromSite && f.source?.url && f.source?.evidence && snapshot) {
      const text = pageTextFor(root, snapshot, f.source.url);
      if (text !== null && !normaliseForMatch(text).includes(normaliseForMatch(f.source.evidence))) {
        add('PROF-05', 'critical', `${at}/source/evidence`, `The evidence for "${f.id}" does not appear verbatim in the captured text of ${f.source.url}.`, 'Quote the sentence exactly as captured (site/pages/*.txt), or set the fact to "needs_confirmation".');
      }
    }
  });

  if (pending.length) add('PROF-10', 'info', '', `${pending.length} value(s) need confirmation: ${pending.slice(0, 20).join(', ')}${pending.length > 20 ? ', …' : ''}`, '');
  return out;
}
