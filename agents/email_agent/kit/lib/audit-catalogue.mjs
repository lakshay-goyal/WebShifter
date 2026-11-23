// Check catalogue of the audit (blueprint §3.8; PRD §23.2). The human-readable catalogue with every check ID lives in
// skills/email-quality-auditor/references/check-catalogue.md; this file holds what the toolkit needs: the catalogue
// version recorded in every report, the check groups listed under `checks`, and the IDs the audit itself raises.
//
// Audit check IDs (prefix AUD- is not used by the PRD). PRD IDs are reused where the PRD numbers the rule.
//
// | ID     | Severity           | Rule                                                                                         |
// |--------|--------------------|----------------------------------------------------------------------------------------------|
// | AUD-01 | critical           | Completeness: a planned artifact does not exist (PRD §23.2 "workflow completeness")           |
// | AUD-02 | critical           | A transactional email's footer shows a protected fact that is not user_provided or verified   |
// |        |                    | (PRD §9.3: needs_confirmation "blocks any email that needs it")                               |
// | SEC-5  | critical           | The same, for a commercial email (PRD §22.2)                                                  |
// | SEC-2  | critical           | A key-like string appears in a file under the store (PRD §22.2)                               |
// | AUD-03 | info / warning     | Cross-workflow frequency simulation: estimated maximum emails per day; warning when the       |
// |        |                    | commercial count exceeds what the workflows' own minimum gap implies (PRD §23.2)              |
// | AUD-04 | warning            | A check was skipped, so the affected artifacts cannot be plain `ready` (blueprint §3.8)       |
// | K-03   | warning            | A static link did not resolve to 2xx or 3xx (`links check`, PRD §20.7)                        |
// | I-06   | info / warning     | Image weight recorded; warning above 1 MB in total, or an animated GIF of 500 KB or more      |
// | REV-*  | set by the reviewer| Model review pass, entered only through `audit review` (see REVIEW_CHECKS)                    |

export const CHECK_CATALOGUE_VERSION = '1.0.0';
export const AUDITOR = 'email-quality-auditor';

/** Check groups in report order. `family` groups run `validate <family>` (schema plus rules). */
export const CHECK_GROUPS = [
  { check: 'site', family: 'site', ids: 'SCHEMA, SITE-*' },
  { check: 'profile', family: 'profile', ids: 'SCHEMA, PROF-*' },
  { check: 'tokens', family: 'tokens', ids: 'SCHEMA, TOK-*' },
  { check: 'plan', family: 'plan', ids: 'SCHEMA, PLAN-*' },
  { check: 'workflows', family: 'workflows', ids: 'SCHEMA, WF-*, WFX-*' },
  { check: 'content', family: 'content', ids: 'SCHEMA, CNT-*, P-*, SEC-5, SEC-6, SEC-9, SEC-10, X-02, X-03' },
  { check: 'templates', ids: 'H-*, L-*, T-*, I-01…I-05, D-*, A-*, S-01, K-01, K-02, K-04, K-05, P-*, X-*, TPL-*, TIER-*' },
  { check: 'templates-rendered', ids: 'L-02, L-07, P-07, P-08, A-03, A-05, A-08, D-04 (headless browser)' },
  { check: 'completeness', ids: 'AUD-01' },
  { check: 'protected-facts', ids: 'SEC-5, AUD-02' },
  { check: 'secrets', ids: 'SEC-2' },
  { check: 'frequency', ids: 'AUD-03' },
  { check: 'links', ids: 'K-03' },
  { check: 'images', ids: 'I-06' },
  { check: 'review', ids: 'REV-*' },
];

/** The fixed review questions (blueprint §3.8 steps 3 and 4). Text lives in the skill's content-review-checklist.md. */
export const REVIEW_CHECKS = {
  'REV-01': 'A statement of fact does not match the cited fact',
  'REV-02': 'The subject does not describe the body, or promotional content appears in a transactional email',
  'REV-03': 'The legal class is not what the classification rules give when applied afresh',
  'REV-04': 'The presentation tier does not fit the content actually written',
  'REV-05': 'Wording is misleading, pressuring or reads as a commitment the business has not made',
  'REV-06': 'A visible defect in the mobile preview that lint did not catch',
};
export const REVIEW_QUESTION_COUNT = 5;

/** Skill that owns each part of the store, for findings the audit attaches to arbitrary files. */
export function ownerOfPath(rel) {
  if (rel.startsWith('site/')) return 'website-analyzer';
  if (rel === 'business-profile.json') return 'business-discovery';
  if (rel.startsWith('design/')) return 'design-system-extractor';
  if (rel.startsWith('plan/')) return 'email-strategy-planner';
  if (rel.startsWith('workflows/')) return 'email-workflow-generator';
  if (rel.startsWith('content/')) return 'email-copywriter';
  if (rel.startsWith('templates/') || rel.startsWith('previews/')) return 'email-template-builder';
  if (rel.startsWith('handoff/')) return 'integration-handoff';
  if (rel.startsWith('reports/')) return 'excel-report-builder';
  return 'ecommerce-email-automation';
}

export const OWNER_AREA = {
  'website-analyzer': 'site', 'business-discovery': 'profile', 'design-system-extractor': 'tokens', 'email-strategy-planner': 'plan',
  'email-workflow-generator': 'workflow', 'email-copywriter': 'content', 'email-template-builder': 'template',
  'integration-handoff': 'handoff', 'excel-report-builder': 'workbook', 'email-quality-auditor': 'package', 'ecommerce-email-automation': 'package',
};
